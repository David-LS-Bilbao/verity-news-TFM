'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const engine=require('../../tools/embedding-eval/ledger-engine.cjs');
const legacy=require('../../tools/embedding-eval/live.cjs');
const core=require('../../tools/embedding-eval/core.cjs');
const dataset=require('../../tools/embedding-eval/fixtures/news-es-v1.json');
const vector=[1,...Array(767).fill(0)];
const response=()=>({ok:true,status:200,json:async()=>({embedding:{values:vector}})});
function spec(count=2,minIntervalMs=2100) {
 return {planHash:core.hash({protocol:'new-reviewed-fixture',count}),datasetHash:core.hash({fixture:'synthetic',count}),
  maxBudgetMicrosUSD:200000,maxAttempts:count,minIntervalMs,tasks:Array.from({length:count},(_,index)=>{
   const model=index<count/2?'gemini-embedding-001':'gemini-embedding-2';
   const body={model:'models/'+model,outputDimensionality:768,content:{parts:[{text:'Synthetic evaluation fixture '+index}]}};
   if(model.endsWith('001'))body.taskType='RETRIEVAL_DOCUMENT';
   return {key:'fixture:'+index,dimensions:768,spaceId:core.hash({model}),request:{url:'https://generativelanguage.googleapis.com/v1beta/models/'+model+':embedContent',body},
    requestHash:core.hash(body),reservation:model.endsWith('001')?308:1639};
  })};
}
function context(reviewed,ledger=engine.createLedger(reviewed,200000)) {
 let time=0;const starts=[];const saves=[];const waits=[];const progress=[];
 return {spec:reviewed,ledger,budgetMicrosUSD:200000,apiKey:'fixture-secret-never-log',
  now:()=>time,wait:async milliseconds=>{waits.push(milliseconds);time+=milliseconds;},
  save:async value=>{saves.push(structuredClone(value));},fetchImpl:async()=>{starts.push(time);return response();},
  onProgress:value=>{progress.push(value);},starts,saves,waits,progress,advance:milliseconds=>{time+=milliseconds;}};
}

test('legacy fingerprint and the closed 72-request/0.10 USD contract remain exact',()=>{
 const ledger=legacy.createLedger(dataset,100000);
 assert.equal(ledger.planHash,'958b45ddfbbdb2eab356248d6709719de1e64b275d8d37f09958e7679352c526');
 assert.equal(ledger.version,1);assert.equal(ledger.maxAttempts,72);
 assert.equal(legacy.validateLedger(dataset,JSON.parse(JSON.stringify(ledger)),100000),0);
 assert.throws(()=>legacy.createLedger(dataset,200000),/BUDGET/);
});

test('new 192-attempt budget is separate and bounded at 0.20 USD',()=>{
 const approved=spec(192);const ledger=engine.createLedger(approved,200000);
 assert.equal(ledger.maxAttempts,192);assert.equal(engine.validateLedger(approved,ledger,200000),0);
 for(const budget of [100000,186911,200001,0,NaN,0.2])assert.throws(()=>engine.createLedger(approved,budget),/BUDGET/);
 assert.throws(()=>legacy.validateLedger(dataset,ledger,100000));
 const old=legacy.createLedger(dataset,100000);assert.throws(()=>engine.validateLedger(approved,old,200000));
});

test('192 simulated requests honor cadence and persist every reservation before dispatch',async()=>{
 const approved=spec(192);const run=context(approved);const baseFetch=run.fetchImpl;
 run.fetchImpl=async(...args)=>{
  const durable=run.saves.at(-1);assert.equal(durable.attempts.at(-1).status,'reserved');
  assert.equal(durable.attempts.length,run.starts.length+1);
  assert.equal(args[1].redirect,'error');assert.equal(args[1].headers['x-goog-api-key'],run.apiKey);
  return baseFetch(...args);
 };
 run.onProgress=value=>{assert.equal(run.saves.at(-1).attempts.at(-1).status,'completed');run.progress.push(value);};
 await engine.executeEvaluation(run);
 assert.equal(run.starts.length,192);assert.equal(run.waits.length,191);
 assert.ok(run.starts.slice(1).every((start,index)=>start-run.starts[index]>=2100));
 assert.equal(run.progress.length,192);assert.deepEqual(run.progress.at(-1),{completed:192,total:192,key:'fixture:191',reservedMicrosUSD:186912});
 assert.equal(engine.validateLedger(approved,run.ledger,200000),186912);
 assert.equal(JSON.stringify(run.ledger).includes(run.apiKey),false);
});

const malformed=[
 ['missing spec',()=>null],['wrong plan hash',s=>{s.planHash='bad';}],['wrong dataset hash',s=>{s.datasetHash='bad';}],
 ['duplicate key',s=>{s.tasks[1].key=s.tasks[0].key;}],['wrong space hash',s=>{s.tasks[0].spaceId='bad';}],
 ['wrong body hash',s=>{s.tasks[0].requestHash='0'.repeat(64);}],['zero reservation',s=>{s.tasks[0].reservation=0;}],
 ['overspent approved cap',s=>{s.tasks[0].reservation=200001;}],['wrong attempt count',s=>{s.maxAttempts=3;}],
 ['negative interval',s=>{s.minIntervalMs=-1;}],['wrong dimensions',s=>{s.tasks[0].dimensions=3072;}],
 ['HTTP URL',s=>{s.tasks[0].request.url=s.tasks[0].request.url.replace('https:','http:');}],
 ['foreign domain',s=>{s.tasks[0].request.url=s.tasks[0].request.url.replace('generativelanguage.googleapis.com','example.test');}],
 ['query credential',s=>{s.tasks[0].request.url+='?key=fixture-secret';}],
 ['userinfo',s=>{s.tasks[0].request.url=s.tasks[0].request.url.replace('https://','https://fixture-secret@');}],
 ['URL fragment',s=>{s.tasks[0].request.url+='#fragment';}],['unapproved model',s=>{s.tasks[0].request.url=s.tasks[0].request.url.replace('gemini-embedding-001','other-model');}],
 ['URL/body model mismatch',s=>{s.tasks[0].request.body.model='models/gemini-embedding-2';}],
 ['wrong requested dimensions',s=>{s.tasks[0].request.body.outputDimensionality=3072;}],
 ['credential header request',s=>{s.tasks[0].request.headers={Authorization:'fixture-secret'};}],
 ['embedded body credential',s=>{s.tasks[0].request.body.apiKey='fixture-secret';}],
 ['oversize text',s=>{s.tasks[0].request.body.content.parts[0].text='x'.repeat(1001);}],
 ['wrong task type',s=>{s.tasks[0].request.body.taskType='CLASSIFICATION';}],
];
for(const [label,mutate]of malformed)test('malformed '+label+' prevents all persistence and provider calls',async()=>{
 const approved=spec();const run=context(approved);const mutated=mutate(approved);run.spec=mutated===undefined?approved:mutated;
 await assert.rejects(()=>engine.executeEvaluation(run));assert.equal(run.saves.length,0);assert.equal(run.starts.length,0);
});

test('repeated text hashes are allowed when distinct reviewed task keys deliberately reuse an input',()=>{
 const approved=spec();approved.tasks[1]={...structuredClone(approved.tasks[0]),key:'fixture:other'};
 assert.doesNotThrow(()=>engine.createLedger(approved,200000));
});

for(const status of ['reserved','failed'])test('any '+status+' checkpoint blocks every new effect',async()=>{
 const approved=spec();const run=context(approved);const task=approved.tasks[0];
 run.ledger.attempts.push({key:task.key,spaceId:task.spaceId,requestHash:task.requestHash,reservation:task.reservation,status});
 await assert.rejects(()=>engine.executeEvaluation(run),/REQUIRES_REVIEW/);
 assert.equal(run.starts.length,0);assert.equal(run.saves.length,0);assert.equal(run.waits.length,0);
});

test('out-of-order prefix and missing completed vector cannot reset accounting',async()=>{
 for(const corruption of ['order','vector','budget','hash']) {
  const approved=spec();const run=context(approved);const task=approved.tasks[0];
  run.ledger.attempts.push({key:task.key,spaceId:task.spaceId,requestHash:task.requestHash,reservation:task.reservation,status:'completed'});
  run.ledger.vectors[task.key]=vector;
  if(corruption==='order')run.ledger.attempts[0].key=approved.tasks[1].key;
  if(corruption==='vector')delete run.ledger.vectors[task.key];
  if(corruption==='budget')run.ledger.budgetMicrosUSD=200001;
  if(corruption==='hash')run.ledger.datasetHash='0'.repeat(64);
  await assert.rejects(()=>engine.executeEvaluation(run));assert.equal(run.starts.length,0);assert.equal(run.saves.length,0);
 }
});

test('resume conservatively waits before its first request without persistence during the wait',async()=>{
 const approved=spec();const run=context(approved);const task=approved.tasks[0];
 run.ledger.attempts.push({key:task.key,spaceId:task.spaceId,requestHash:task.requestHash,reservation:task.reservation,status:'completed'});
 run.ledger.vectors[task.key]=vector;
 const wait=run.wait;run.wait=async milliseconds=>{assert.equal(run.saves.length,0);assert.equal(run.starts.length,0);await wait(milliseconds);};
 await engine.executeEvaluation(run);assert.deepEqual(run.starts,[2100]);assert.deepEqual(run.waits,[2100]);
 const complete=context(approved,run.ledger);complete.now=()=>{throw Error('should not read clock');};
 await engine.executeEvaluation(complete);assert.equal(complete.saves.length,0);assert.equal(complete.starts.length,0);
});

test('latency counts toward cadence and an early timer wakeup waits again',async()=>{
 const run=context(spec());let calls=0;
 run.fetchImpl=async()=>{run.starts.push(run.now());run.advance(400);return response();};
 const wait=run.wait;run.wait=async milliseconds=>{calls++;await wait(calls===1?milliseconds-100:milliseconds);};
 await engine.executeEvaluation(run);assert.deepEqual(run.starts,[0,2100]);assert.deepEqual(run.waits,[1600,100]);
});

test('broken pacing clocks and failed waits never dispatch an additional request',async()=>{
 for(const failure of ['no advance','backward','throw']) {
  const run=context(spec());
  run.wait=async()=>{if(failure==='throw')throw Error(run.apiKey);if(failure==='backward')run.advance(-1);};
  await assert.rejects(()=>engine.executeEvaluation(run),error=>{assert.equal(error.message.includes(run.apiKey),false);return true;});
  assert.equal(run.starts.length,1);assert.equal(run.saves.length,2);
 }
});

test('provider failure has no implicit retry, preserves reservation and emits no raw error or credential',async()=>{
 const run=context(spec());run.fetchImpl=async()=>{run.starts.push(run.now());throw Error(run.apiKey);};
 await assert.rejects(()=>engine.executeEvaluation(run),error=>{assert.match(error.message,/NO_AUTOMATIC_RETRY/);assert.equal(error.message.includes(run.apiKey),false);return true;});
 assert.equal(run.ledger.attempts[0].status,'failed');assert.equal(run.ledger.attempts[0].reservation,308);
 assert.equal(run.starts.length,1);assert.equal(run.progress.length,0);assert.equal(JSON.stringify(run.ledger).includes(run.apiKey),false);
 await assert.rejects(()=>engine.executeEvaluation(run),/REQUIRES_REVIEW/);assert.equal(run.starts.length,1);
});

test('reservation persistence failure stops before fetch and redacts the persistence error',async()=>{
 const run=context(spec());run.save=async()=>{throw Error(run.apiKey);};
 await assert.rejects(()=>engine.executeEvaluation(run),/^Error: LEDGER_PERSISTENCE_FAILED$/);assert.equal(run.starts.length,0);
});

test('result persistence failure leaves a durable reserved attempt and prevents duplicate billing on resume',async()=>{
 const run=context(spec());let stored;let writes=0;
 run.save=async value=>{if(++writes===2)throw Error(run.apiKey);stored=structuredClone(value);};
 await assert.rejects(()=>engine.executeEvaluation(run),/LEDGER_PERSISTENCE_FAILED/);assert.equal(run.starts.length,1);
 const resume=context(run.spec,stored);await assert.rejects(()=>engine.executeEvaluation(resume),/REQUIRES_REVIEW/);assert.equal(resume.starts.length,0);
 await assert.rejects(()=>engine.executeEvaluation(run),/REQUIRES_REVIEW/);assert.equal(run.starts.length,1);
});

test('reviewed requests cannot change through asynchronous hooks or persistence snapshots',async()=>{
 const run=context(spec());const urls=run.spec.tasks.map(task=>task.request.url);const persist=run.save;
 run.save=async snapshot=>{await persist(snapshot);snapshot.planHash='corrupted by persistence hook';};
 run.onProgress=async()=>{run.spec.tasks[1].request.url='https://example.test/not-approved';};
 run.fetchImpl=async(url)=>{assert.equal(url,urls[run.starts.length]);run.starts.push(run.now());return response();};
 await engine.executeEvaluation(run);assert.equal(run.starts.length,2);
});

test('progress errors stop after durable completion without exposing callback details',async()=>{
 const run=context(spec());run.onProgress=async()=>{throw Error(run.apiKey);};
 await assert.rejects(()=>engine.executeEvaluation(run),/^Error: PROGRESS_CALLBACK_FAILED$/);
 assert.equal(run.saves.at(-1).attempts[0].status,'completed');assert.equal(run.starts.length,1);
});

test('vector normalization checks exact dimension, finite nonzero norm and unit output',()=>{
 for(const value of [Array(768).fill(0),Array(768).fill(1e308),[NaN,...Array(767).fill(0)],Array(767).fill(1)])assert.throws(()=>engine.normalizeVector(value,768));
 assert.throws(()=>engine.normalizeVector(vector,3072));assert.deepEqual(engine.normalizeVector([2,...Array(767).fill(0)],768),vector);
});
