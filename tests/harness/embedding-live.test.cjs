'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');const path=require('node:path');
const {createLedger,validateLedger,normalizeVector,executeEvaluation,results}=require('../../tools/embedding-eval/live.cjs');
const dataset=require('../../tools/embedding-eval/fixtures/news-es-v1.json');
const budget=100000;const vector=[1,...Array(767).fill(0)];
const response=()=>({ok:true,json:async()=>({embedding:{values:vector}})});
test('dry-run CLI never needs a credential or performs network I/O',()=>{
 const output=execFileSync(process.execPath,[path.resolve(__dirname,'../../tools/embedding-eval/live.cjs')],{env:{...process.env,GEMINI_API_KEY:''},encoding:'utf8'});
 const p=JSON.parse(output);assert.equal(p.networkExecuted,false);assert.equal(p.maxAttempts,72);assert.match(p.approvalFingerprint,/^[0-9a-f]{64}$/);
});
test('insufficient/ambiguous budgets fail before executing a pilot',()=>{
 for(const cost of [0,70091,100001,NaN,0.1])assert.throws(()=>createLedger(dataset,cost));
});
test('successful mocked pilot persists reservations before each request and has exactly 72 attempts',async()=>{
 const ledger=createLedger(dataset,budget);let count=0,persisted;
 await executeEvaluation({dataset,ledger,budgetMicrosUSD:budget,apiKey:'fixture-only-key',save:async state=>{persisted=structuredClone(state);},fetchImpl:async(url,options)=>{
  count++;assert.equal(persisted.attempts.length,count);assert.equal(persisted.attempts.at(-1).status,'reserved');
  assert.equal(options.redirect,'error');assert.equal(options.headers['x-goog-api-key'],'fixture-only-key');
  assert.match(url,/^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-embedding-/);
  return response();
 }});
 assert.equal(count,72);assert.equal(Object.keys(ledger.vectors).length,72);assert.equal(validateLedger(dataset,ledger,budget),70092);
 assert.equal(JSON.stringify(ledger).includes('fixture-only-key'),false);
 const report=results(dataset,ledger);assert.equal(report.actualBilledCostUSD,null);assert.equal(report.networkExecuted,false);assert.equal(report.executionMode,'simulated');assert.equal(report.releaseApproved,false);
});
test('completed checkpoints resume without sending any request',async()=>{
 const ledger=createLedger(dataset,budget);
 await executeEvaluation({dataset,ledger,budgetMicrosUSD:budget,apiKey:'fixture',save:async()=>{},fetchImpl:async()=>response()});
 await executeEvaluation({dataset,ledger,budgetMicrosUSD:budget,apiKey:'fixture',save:async()=>{throw Error('should not write');},fetchImpl:async()=>{throw Error('should not request');}});
});
test('a timeout consumes its reservation and cannot be retried implicitly on resume',async()=>{
 const ledger=createLedger(dataset,budget);let requests=0;
 const context={dataset,ledger,budgetMicrosUSD:budget,apiKey:'fixture',save:async()=>{},fetchImpl:async()=>{requests++;throw Error('timeout with provider-secret');}};
 await assert.rejects(()=>executeEvaluation(context),/NO_AUTOMATIC_RETRY/);
 assert.equal(ledger.attempts[0].status,'failed');assert.equal(validateLedger(dataset,ledger,budget),308);
 await assert.rejects(()=>executeEvaluation(context),/REQUIRES_REVIEW/);assert.equal(requests,1);
});
test('failed reservation persistence prevents the provider call',async()=>{
 let requests=0;
 await assert.rejects(()=>executeEvaluation({dataset,ledger:createLedger(dataset,budget),budgetMicrosUSD:budget,apiKey:'fixture',
  save:async()=>{throw Error('disk unavailable');},fetchImpl:async()=>{requests++;return response();}}));
 assert.equal(requests,0);
});
test('crash after billing but before result persistence stays ambiguous on durable resume',async()=>{
 const ledger=createLedger(dataset,budget);let stored,saves=0,requests=0;
 await assert.rejects(()=>executeEvaluation({dataset,ledger,budgetMicrosUSD:budget,apiKey:'fixture',save:async value=>{
  saves++;if(saves===2)throw Error('disk failed');stored=structuredClone(value);
 },fetchImpl:async()=>{requests++;return response();}}));
 assert.equal(stored.attempts[0].status,'reserved');
 await assert.rejects(()=>executeEvaluation({dataset,ledger:stored,budgetMicrosUSD:budget,apiKey:'fixture',save:async()=>{},fetchImpl:async()=>{requests++;return response();}}),/REQUIRES_REVIEW/);
 assert.equal(requests,1);
});
test('HTTP failure and malformed dimension stop without following another request',async()=>{
 for(const bad of [{ok:false,json:async()=>({})},{ok:true,json:async()=>({embedding:{values:[1,2]}})}]){
  const ledger=createLedger(dataset,budget);let count=0;
  await assert.rejects(()=>executeEvaluation({dataset,ledger,budgetMicrosUSD:budget,apiKey:'fixture',save:async()=>{},fetchImpl:async()=>{count++;return bad;}}));
  assert.equal(count,1);assert.equal(ledger.attempts[0].status,'failed');
 }
});
test('checkpoint corruption or different approved plan cannot silently reset accounting',()=>{
 const ledger=createLedger(dataset,budget);ledger.planHash='wrong';assert.throws(()=>validateLedger(dataset,ledger,budget));
 const empty=createLedger(dataset,budget);assert.throws(()=>results(dataset,empty),/INCOMPLETE/);
});
test('vectors reject wrong dimensions, zero and nonfinite components',()=>{
 for(const input of [[1,2],Array(768).fill(0),[Infinity,...Array(767).fill(0)],[NaN,...Array(767).fill(0)]])assert.throws(()=>normalizeVector(input,768));
 assert.deepEqual(normalizeVector([2,...Array(767).fill(0)],768),vector);
});

for(const status of ['reserved','failed']) {
 test('no new charge is allowed with a later '+status+' attempt in a corrupted checkpoint',async()=>{
  const {hash,prepareRequest,CANDIDATES,spaceId}=require('../../tools/embedding-eval/core.cjs');
  const ledger=createLedger(dataset,budget);const profile=CANDIDATES[0];const doc=dataset.documents[1];
  ledger.attempts.push({key:`${profile.id}:document:${doc.id}`,requestHash:hash(prepareRequest(profile.id,'document',doc).body),
    spaceId:spaceId(profile),reservation:308,status});
  let requests=0;
  await assert.rejects(()=>executeEvaluation({dataset,ledger,budgetMicrosUSD:budget,apiKey:'fixture',save:async()=>{},
    fetchImpl:async()=>{requests++;return response();}}));
  assert.equal(requests,0);
 });
}
