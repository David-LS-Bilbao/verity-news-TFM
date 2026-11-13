'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {hash,CANDIDATES}=require('../../tools/embedding-eval/core.cjs');
const {makeSpec}=require('../../tools/embedding-eval/validation-protocol.cjs');
const {createLedger}=require('../../tools/embedding-eval/ledger-engine.cjs');
const {makeEvidencePlan,scoreEvidenceResults,validatePlan}=require('../../tools/embedding-eval/evidence-protocol.cjs');
const dataset=require('../../tools/embedding-eval/fixtures/news-es-validation-v2.json');
const review=require('../../tools/embedding-eval/fixtures/news-es-validation-v2.review.json');
const profile={model:'gemini-2.5-flash-lite',inputMicrosPerMillion:100000,outputMicrosPerMillion:400000,maxInputTokens:8192,maxOutputTokens:1024};
const prompts={version:'test/v1',proposal:'Propose whole supported sentences',verification:'Verify question and cited answer'};
function ledger(){
 const spec=makeSpec(dataset,review);const result=createLedger(spec,200000);
 for(const task of spec.tasks){
  const parts=task.key.split(':');const id=parts.slice(2).join(':');
  const query=dataset.queries.find(q=>q.id===id);const documentId=query?(query.relevantIds[0]||query.topicalIds[0]):id;
  const index=dataset.documents.findIndex(d=>d.id===documentId);assert.ok(index>=0);
  const vector=Array(768).fill(0);vector[index]=1;
  result.attempts.push({key:task.key,requestHash:task.requestHash,spaceId:task.spaceId,reservation:task.reservation,status:'completed',httpStatus:200});result.vectors[task.key]=vector;
 }
 return result;
}
const saved=ledger();const plan=makeEvidencePlan(dataset,review,saved,profile,prompts);
const abstain=()=>({version:'evidence-answer/v1',decision:'abstain',reason:'insufficient_evidence'});
function answer(c,text,originalId){
 const source=c.input.sources.find(s=>c.sourceMap.find(m=>m.id===s.id).originalId===originalId);assert.ok(source);
 const start=source.text.indexOf(text);assert.ok(start>=0);const end=start+text.length;
 const citation={sourceId:source.id,sourceHash:source.sourceHash,start,end,quote:text};const index=c.input.sources.indexOf(source);
 const bound={version:'evidence-support/v1',proposalVersion:'evidence-answer/v1',question:c.input.question,
  sources:c.input.sources.map((s,i)=>({...s,id:`s${i+1}`})),evidence:[{sourceId:`s${index+1}`,sourceHash:source.sourceHash,start,end}],answerEvidenceIndex:0,
  originBinding:c.input.sources.map(s=>({id:s.id,sourceHash:s.sourceHash}))};
 return {version:'evidence-answer/v1',decision:'answer',answer:text,citations:[citation],requestDigest:hash(bound)};
}
function results(){return plan.cases.map(c=>{
 const query=dataset.queries.find(q=>q.id===c.queryId);const e=query.evidence[0];
 const output=query.answerable?answer(c,e.quote,e.documentId):abstain();
 return {caseId:c.caseId,caseHash:c.caseHash,planHash:plan.planHash,output};
});}
function change(rows,predicate,output){const index=plan.cases.findIndex(predicate);assert.ok(index>=0);rows[index].output=output(plan.cases[index]);return rows;}

test('fixed calibration plan reserves all128 potential calls conservatively and never authorizes execution',()=>{
 assert.equal(plan.cases.length,64);assert.equal(plan.maxAttempts,128);assert.equal(plan.reservationPerAttemptMicrosUSD,1229);assert.equal(plan.reservedMicrosUSD,157312);
 assert.equal(plan.maxBudgetMicrosUSD,200000);assert.equal(plan.networkExecuted,false);assert.equal(plan.requiresNewExplicitBudget,true);assert.equal(plan.validationEvaluated,false);
 assert.ok(Object.isFrozen(plan.cases[0].input));
 for(const c of plan.cases){const payload=JSON.stringify(c.input);assert.ok(!payload.includes('unknown-'));assert.ok(!payload.includes('relevantIds'));assert.ok(!payload.includes(c.queryId));}
});
test('profile URLs, fractional ceilings, missing rates and budget overflow fail before any execution',()=>{
 for(const p of [{...profile,model:'https://example.test'},{...profile,maxOutputTokens:1.5},{...profile,inputMicrosPerMillion:undefined},{...profile,maxOutputTokens:1000000}])
  assert.throws(()=>makeEvidencePlan(dataset,review,saved,p,prompts));
});
test('prompts and generation profile are bound to different plan hashes',()=>{
 assert.notEqual(makeEvidencePlan(dataset,review,saved,profile,{...prompts,verification:'Changed verification'}).planHash,plan.planHash);
 assert.notEqual(makeEvidencePlan(dataset,review,saved,{...profile,maxOutputTokens:1000},prompts).planHash,plan.planHash);
});
test('tampered contexts and changed dataset are rejected before scoring',()=>{
 const changed=structuredClone(plan);changed.cases[0].input.question='Modified';assert.throws(()=>validatePlan(changed,dataset),/Stale/);
 const changedData=structuredClone(dataset);changedData.queries[0].text='Modified';assert.throws(()=>scoreEvidenceResults(plan,changedData,results()),/Stale/);
});
test('complete exact-reference answers and negative abstentions meet calibration gates without selecting production model',()=>{
 const scored=scoreEvidenceResults(plan,dataset,results());assert.equal(scored.status,'calibration_eligible_for_review');assert.ok(scored.candidates.every(c=>c.correctPositives===16&&c.negativeAbstentions===16&&c.passes));
 assert.equal(scored.selected,null);assert.equal(scored.validationEvaluated,false);assert.equal(scored.releaseApproved,false);
});
test('unavailable is neither a successful negative abstention nor silently excluded',()=>{
 const rows=change(results(),c=>!dataset.queries.find(q=>q.id===c.queryId).answerable,()=>({version:'evidence-answer/v1',decision:'unavailable',reason:'verification_timeout'}));
 const first=scoreEvidenceResults(plan,dataset,rows).candidates[0];assert.equal(first.negativeAbstentions,15);assert.equal(first.unavailable,1);assert.equal(first.passes,false);
});
test('a valid literal answer to a negative query is an unsupported answer and fails the gate',()=>{
 const rows=change(results(),c=>!dataset.queries.find(q=>q.id===c.queryId).answerable,c=>{
  const source=c.input.sources[0];return answer(c,source.text,c.sourceMap[0].originalId);
 });
 const first=scoreEvidenceResults(plan,dataset,rows).candidates[0];assert.equal(first.unsupportedAnswers,1);assert.equal(first.passes,false);
});
test('truncated reference evidence and an altered answer cannot borrow a correct citation',()=>{
 const positive=c=>dataset.queries.find(q=>q.id===c.queryId).answerable;
 const truncated=change(results(),positive,c=>{const e=dataset.queries.find(q=>q.id===c.queryId).evidence[0];return answer(c,e.quote.slice(0,3),e.documentId);});
 assert.equal(scoreEvidenceResults(plan,dataset,truncated).candidates[0].unsupportedAnswers,1);
 const borrowed=change(results(),positive,c=>{const e=dataset.queries.find(q=>q.id===c.queryId).evidence[0];return {...answer(c,e.quote,e.documentId),answer:'invented'};});
 assert.equal(scoreEvidenceResults(plan,dataset,borrowed).candidates[0].malformed,1);
});
test('empty, contradictory and unbound outputs fail rather than count as abstention',()=>{
 for(const output of [null,{...abstain(),answer:'invented'}, {version:'evidence-answer/v1',decision:'answer',answer:'',citations:[],requestDigest:'0'.repeat(64)}]){
  const scored=scoreEvidenceResults(plan,dataset,change(results(),()=>true,()=>output));assert.equal(scored.candidates[0].malformed,1);assert.equal(scored.candidates[0].passes,false);
 }
});
test('missing, duplicate, stale and reserved result rows are rejected without scoring',()=>{
 assert.throws(()=>scoreEvidenceResults(plan,dataset,results().slice(1)),/Complete/);
 const duplicate=results();duplicate[1]=duplicate[0];assert.throws(()=>scoreEvidenceResults(plan,dataset,duplicate),/duplicate/);
 const stale=results();stale[0].planHash='0'.repeat(64);assert.throws(()=>scoreEvidenceResults(plan,dataset,stale),/Stale/);
 const heldout=results();heldout[0].caseId=dataset.queries.find(q=>q.split==='validation').id;assert.throws(()=>scoreEvidenceResults(plan,dataset,heldout),/foreign/);
});

test('rehashed plans cannot duplicate easy questions or introduce held-out source snapshots',()=>{
 const clone=structuredClone(plan);clone.cases[1]={...clone.cases[0],caseId:clone.cases[1].caseId};
 const {caseHash,...caseBody}=clone.cases[1];clone.cases[1].caseHash=hash(caseBody);
 const {planHash,...body}=clone;clone.planHash=hash(body);
 assert.throws(()=>validatePlan(clone,dataset));
 const reserved=structuredClone(plan);const doc=dataset.documents.find(d=>d.split==='validation');
 reserved.cases[0].sourceMap[0].originalId=doc.id;
 const {caseHash:old,...changed}=reserved.cases[0];reserved.cases[0].caseHash=hash(changed);
 const {planHash:prior,...newBody}=reserved;reserved.planHash=hash(newBody);
 assert.throws(()=>validatePlan(reserved,dataset),/foreign/);
});

test('execution code manifest changes invalidate the approved plan fingerprint',()=>{const a=makeEvidencePlan(dataset,review,saved,profile,prompts,{version:'runtime/v1',files:[['adapter','a'.repeat(64)]]});const b=makeEvidencePlan(dataset,review,saved,profile,prompts,{version:'runtime/v1',files:[['adapter','b'.repeat(64)]]});assert.notEqual(a.planHash,b.planHash);assert.notEqual(a.executionHash,b.executionHash);});
