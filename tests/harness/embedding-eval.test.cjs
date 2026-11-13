'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {prepareRequest,hash,plan,score,lexicalBaseline,validateDataset,spaceId,CANDIDATES,AttemptBudget}=require('../../tools/embedding-eval/core.cjs');
const dataset=require('../../tools/embedding-eval/fixtures/news-es-v1.json');
const perfect=()=>({datasetHash:hash(dataset),system:'oracle-test-only',rows:dataset.queries.map(q=>({queryId:q.id,ids:[...q.relevantIds],abstained:!q.relevantIds.length}))});
test('fixed synthetic corpus includes distractors and negatives',()=>{
 assert.equal(validateDataset(dataset),dataset);assert.equal(dataset.documents.length,16);assert.equal(dataset.queries.length,20);
 assert.equal(dataset.queries.filter(q=>!q.relevantIds.length).length,4);
});
test('plan makes no network calls, index changes or retries',()=>{
 const p=plan(dataset);assert.equal(p.networkExecuted,false);assert.equal(p.applicationIndexChanged,false);
 assert.equal(p.maxAttempts,72);assert.equal(p.retries,0);assert.equal(p.requiresApprovedBudget,true);
 assert.equal(p.candidates.reduce((sum,c)=>sum+Math.round(c.reservedCostUSD*1e6),0),70092);
 assert.equal(p.thresholdStatus,'proposed-not-approved');
});
test('same dimensions do not imply compatible model spaces or recipes',()=>{
 assert.notEqual(spaceId(CANDIDATES[0]),spaceId(CANDIDATES[1]));
 assert.notEqual(spaceId(CANDIDATES[0]),spaceId({...CANDIDATES[0],documentRecipe:'different-v2'}));
 assert.notEqual(spaceId(CANDIDATES[0]),spaceId({...CANDIDATES[0],normalization:'none'}));
});
test('oracle proves metric arithmetic, not model quality',()=>{
 const r=score(dataset,perfect());assert.equal(r.recall,1);assert.equal(r.mrr,1);assert.equal(r.negativeAbstention,1);
 assert.equal(r.outOfScopeResults,0);assert.equal(r.semanticQualityCertified,false);
});
test('wrong ranks lower recall and MRR, wrong-city results are counted',()=>{
 const p=perfect();p.rows[0].ids=['madrid-buses','bilbao-tram-2026'];
 const r=score(dataset,p);assert.equal(r.perQuery[0].recall,0.5);assert.equal(r.perQuery[0].reciprocalRank,0.5);assert.equal(r.outOfScopeResults,1);
});
test('a negative question with irrelevant results is a failed abstention',()=>{
 const p=perfect();p.rows[16]={queryId:'q17',ids:['bilbao-library'],abstained:false};assert.equal(score(dataset,p).negativeAbstention,0.75);
});
test('abstaining on answerable questions gives zero retrieval credit',()=>{
 const p=perfect();p.rows[0]={queryId:'q01',ids:[],abstained:true};const r=score(dataset,p);
 assert.equal(r.perQuery[0].recall,0);assert.equal(r.perQuery[0].reciprocalRank,0);
});
for(const kind of ['dataset-mismatch','unknown-id','duplicate-id','missing-query','duplicate-query','contradictory-abstention']){
 test('rejects unreliable predictions: '+kind,()=>{
  const p=perfect();if(kind==='dataset-mismatch')p.datasetHash='wrong';
  if(kind==='unknown-id')p.rows[0].ids=['not-a-document'];
  if(kind==='duplicate-id')p.rows[0].ids=['bilbao-tram-2026','bilbao-tram-2026'];
  if(kind==='missing-query')p.rows.pop();if(kind==='duplicate-query')p.rows[1].queryId=p.rows[0].queryId;
  if(kind==='contradictory-abstention')p.rows[0].abstained=true;
  assert.throws(()=>score(dataset,p));
 });
}
test('dataset rejects duplicate IDs and relevant labels outside query scope',()=>{
 const d=structuredClone(dataset);d.documents.push(d.documents[0]);assert.throws(()=>validateDataset(d));
 const x=structuredClone(dataset);x.queries[0].relevantIds=['madrid-buses'];assert.throws(()=>validateDataset(x));
});
test('lexical baseline is deterministic, filters scope and does not consume labels',()=>{
 const p=lexicalBaseline(dataset);assert.deepEqual(p,lexicalBaseline(dataset));assert.equal(score(dataset,p).outOfScopeResults,0);
 const x=structuredClone(dataset);x.queries.forEach(q=>{q.relevantIds=[];});assert.deepEqual(lexicalBaseline(x).rows,p.rows);
});
test('invalid thresholds/top-k fail closed',()=>{
 assert.throws(()=>lexicalBaseline(dataset,NaN));assert.throws(()=>score(dataset,perfect(),1.5));
});
test('budget reserves before each attempt and stops at either cap',()=>{
 const b=new AttemptBudget({maxAttempts:2,maxCostMicrosUSD:100});
 assert.deepEqual(b.reserve(60),{attempt:1,reservedMicrosUSD:60});assert.throws(()=>b.reserve(41));assert.equal(b.attempts,1);
 assert.deepEqual(b.reserve(40),{attempt:2,reservedMicrosUSD:100});assert.throws(()=>b.reserve(1));
});
test('failed/timeout attempts are not silently refunded',()=>{
 const b=new AttemptBudget({maxAttempts:1,maxCostMicrosUSD:100});b.reserve(70);assert.throws(()=>b.reserve(1));assert.equal(b.reservedMicrosUSD,70);
});
test('unsafe or ambiguous budgets are rejected',()=>{
 for(const x of [0,-1,1.2,NaN,Infinity,Number.MAX_SAFE_INTEGER+1])assert.throws(()=>new AttemptBudget({maxAttempts:x,maxCostMicrosUSD:100}));
 const b=new AttemptBudget({maxAttempts:1,maxCostMicrosUSD:100});assert.throws(()=>b.reserve(0));
});

test('candidate request recipes differ and dimensions are explicit, without sending requests',()=>{
 const one=prepareRequest('gemini-001-768','document',{title:'Medio',text:'Texto'});
 const two=prepareRequest('gemini-2-768','query',{text:'Pregunta'});
 assert.equal(one.body.taskType,'RETRIEVAL_DOCUMENT');assert.equal(one.body.outputDimensionality,768);
 assert.equal(two.body.taskType,undefined);assert.equal(two.body.outputDimensionality,768);
 assert.equal(two.body.content.parts[0].text,'task: search result | query: Pregunta');
 assert.notEqual(one.spaceId,two.spaceId);assert.equal(two.networkExecuted,false);
});
test('request preparation rejects unknown candidates, empty input and oversized Unicode text',()=>{
 assert.throws(()=>prepareRequest('text-embedding-004','query',{text:'x'}));
 assert.throws(()=>prepareRequest('gemini-2-768','query',{text:'   '}));
 assert.throws(()=>prepareRequest('gemini-2-768','query',{text:'ñ'.repeat(600)}));
});
