'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const {randomUUID}=require('node:crypto');
const {hash,CANDIDATES}=require('../../tools/embedding-eval/core.cjs');const engine=require('../../tools/embedding-eval/ledger-engine.cjs');
const {PROTOCOL,validateIndependentDataset,makePlan,makeSpec,splitData,calibrate,freezeCalibration,evaluateHeldout}=require('../../tools/embedding-eval/validation-protocol.cjs');
const {finalize,writeFreezeOnce}=require('../../tools/embedding-eval/validation-run.cjs');
const dataset=require('../../tools/embedding-eval/fixtures/news-es-validation-v2.json');const review=require('../../tools/embedding-eval/fixtures/news-es-validation-v2.review.json');
function rankings(data,negativeScore=0.4){return Object.fromEntries(CANDIDATES.map(p=>[p.id,data.queries.map(q=>({queryId:q.id,ranked:q.answerable?q.relevantIds.map(id=>({id,score:0.9})):[{id:q.topicalIds[0],score:negativeScore}]}))]));}
function oracleLedger(){
 const spec=makeSpec(dataset,review),ledger=engine.createLedger(spec,200000,'simulated');
 const docMap=new Map(dataset.documents.map((d,i)=>[d.id,i]));const queryMap=new Map(dataset.queries.map((q,i)=>[q.id,{q,i}]));
 for(const task of spec.tasks){
  const [,kind,id]=task.key.split(':');const values=Array(768).fill(0);
  if(kind==='document')values[docMap.get(id)]=1;
  else{const {q,i}=queryMap.get(id);if(q.answerable)for(const doc of q.relevantIds)values[docMap.get(doc)]=1/Math.sqrt(q.relevantIds.length);else values[200+i]=1;}
  ledger.attempts.push({key:task.key,requestHash:task.requestHash,spaceId:task.spaceId,reservation:task.reservation,status:'completed',httpStatus:200,latencyMs:1});ledger.vectors[task.key]=values;
 }
 return ledger;
}
test('new corpus has disjoint events/cities and eight candidates per question',()=>{assert.equal(validateIndependentDataset(dataset),dataset);assert.equal(dataset.documents.length,32);assert.equal(dataset.queries.length,64);});
test('new budget is separate from the exhausted pilot',()=>{
 const p=makePlan(dataset,review);assert.equal(p.maxAttempts,192);assert.equal(p.reservedMicrosUSD,186912);assert.equal(p.maxBudgetMicrosUSD,200000);assert.equal(p.networkExecuted,false);
 assert.throws(()=>engine.createLedger(makeSpec(dataset,review),100000));assert.throws(()=>engine.createLedger(makeSpec(dataset,review),200001));
});
test('stale label review cannot authorize changed data',()=>{assert.throws(()=>makePlan({...dataset,notice:'changed'},review));});
test('invalid evidence or duplicate questions fail before provider execution',()=>{
 const x=structuredClone(dataset);x.queries.find(q=>q.answerable).evidence[0].quote='not in any document';assert.throws(()=>validateIndependentDataset(x));
 const y=structuredClone(dataset);y.queries[1].text=y.queries[0].text;assert.throws(()=>validateIndependentDataset(y));
});
test('families/cities cannot leak between splits',()=>{
 const x=structuredClone(dataset);x.documents.find(d=>d.split==='validation').family=x.documents.find(d=>d.split==='calibration').family;assert.throws(()=>validateIndependentDataset(x));
});
test('calibration chooses the lowest passing threshold and fixed lower-price tie-break',()=>{
 const data=splitData(dataset,'calibration');const result=calibrate(data,rankings(data));
 assert.equal(result.status,'calibration_eligible');assert.equal(result.selected.threshold,0.41);assert.equal(result.selected.candidate,'gemini-001-768');assert.equal(result.validationEvaluated,false);
});
test('a 15/16 negative rejection is below the frozen .95 criterion',()=>{
 const data=splitData(dataset,'calibration'),r=rankings(data);for(const p of CANDIDATES){const row=r[p.id].find(row=>!data.queries.find(q=>q.id===row.queryId).answerable);row.ranked[0].score=0.95;}
 const result=calibrate(data,r);assert.equal(result.status,'calibration_blocked');assert.equal(result.selected,null);
});
test('calibration input rejects held-out rows entirely',()=>{
 const data=splitData(dataset,'calibration');assert.throws(()=>calibrate({...data,queries:[...data.queries,splitData(dataset,'validation').queries[0]]},rankings(data)));
});
test('selection does not change when held-out vectors change',()=>{
 const ledger=oracleLedger(),first=freezeCalibration(dataset,review,ledger);
 const changed=structuredClone(ledger);
 for(const p of CANDIDATES)for(const q of dataset.queries.filter(q=>q.split==='validation'))changed.vectors[`${p.id}:query:${q.id}`]=[1,...Array(767).fill(0)];
 const second=freezeCalibration(dataset,review,changed);assert.deepEqual(second.calibration,first.calibration);assert.deepEqual(second.freeze.selected,first.freeze.selected);
 assert.notEqual(second.freeze.sourceLedgerHash,first.freeze.sourceLedgerHash);
});
test('validation requires an untampered selection frozen for the exact ledger',()=>{
 const ledger=oracleLedger(),f=freezeCalibration(dataset,review,ledger).freeze;
 assert.throws(()=>evaluateHeldout(dataset,review,ledger,null));assert.throws(()=>evaluateHeldout(dataset,review,ledger,{...f,selected:{...f.selected,threshold:0.6}}));
 const result=evaluateHeldout(dataset,review,ledger,f);assert.equal(result.status,'validation_passed_limited_synthetic');assert.equal(result.releaseApproved,false);assert.equal(result.sourceExecutionMode,'simulated');assert.equal(result.newProviderRequests,0);
});
test('failed held-out evaluation does not switch to the other candidate',()=>{
 const ledger=oracleLedger();
 for(const q of dataset.queries.filter(q=>q.split==='validation'&&!q.answerable)){
  const docIndex=dataset.documents.findIndex(d=>d.id===q.topicalIds[0]);const vector=Array(768).fill(0);vector[docIndex]=1;ledger.vectors[`gemini-001-768:query:${q.id}`]=vector;
 }
 const f=freezeCalibration(dataset,review,ledger).freeze;const result=evaluateHeldout(dataset,review,ledger,f);
 assert.equal(result.status,'validation_failed');assert.equal(result.selected.candidate,'gemini-001-768');assert.equal(result.reselectionAllowed,false);
});
test('blocked calibration never writes a freeze or exposes validation metrics',()=>{
 const ledger=oracleLedger();for(const p of CANDIDATES)for(const q of dataset.queries.filter(q=>q.split==='calibration'&&!q.answerable)){
  const i=dataset.documents.findIndex(d=>d.id===q.topicalIds[0]);const v=Array(768).fill(0);v[i]=1;ledger.vectors[`${p.id}:query:${q.id}`]=v;
 }
 let writes=0;const result=finalize({dataset,review,ledger,persistFreeze:()=>{writes++;throw Error('must not write');}});
 assert.equal(result.status,'calibration_blocked');assert.equal(writes,0);assert.equal(result.validationEvaluated,false);assert.equal(result.validationMetrics,undefined);
});
test('freeze persistence must succeed before reserved metrics are returned',()=>{
 assert.throws(()=>finalize({dataset,review,ledger:oracleLedger(),persistFreeze:()=>{throw Error('disk failed');}}));
});
test('freeze file is immutable and can be reused only if exactly identical',()=>{
 const file=path.join(os.tmpdir(),`verity-freeze-${randomUUID()}.json`),f=freezeCalibration(dataset,review,oracleLedger()).freeze;
 try{writeFreezeOnce(file,f);assert.deepEqual(writeFreezeOnce(file,f),f);assert.throws(()=>writeFreezeOnce(file,{...f,freezeId:'altered'}));}finally{if(fs.existsSync(file))fs.unlinkSync(file);}
});
