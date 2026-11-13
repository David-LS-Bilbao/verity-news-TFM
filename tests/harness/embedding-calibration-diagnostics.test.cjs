'use strict';
const{test}=require('node:test');const assert=require('node:assert/strict');const dataset=require('../../tools/embedding-eval/fixtures/news-es-validation-v2.json');
const{CANDIDATES}=require('../../tools/embedding-eval/core.cjs');const{splitData}=require('../../tools/embedding-eval/validation-protocol.cjs');const{summarizeCandidate}=require('../../tools/embedding-eval/validation-calibration-analysis.cjs');
test('diagnostics expose trade-off without changing gates or selecting a failed threshold',()=>{
 const data=splitData(dataset,'calibration');const rankings=data.queries.map(q=>({queryId:q.id,ranked:q.answerable?q.relevantIds.map(id=>({id,score:0.7})):[{id:q.topicalIds[0],score:0.85}]}));
 const x=summarizeCandidate(data,rankings,CANDIDATES[0]);assert.equal(x.anyThresholdPassesAllGates,false);assert.equal(x.bestNegativeRejectionWithRecoveryGates.negativeAbstention,0);
 assert.equal(x.firstThresholdPassingNegativeGate.negativeAbstention,1);assert.equal(x.firstThresholdPassingNegativeGate.recallAt3,0);
});
test('calibration diagnostics refuse held-out data',()=>{
 assert.throws(()=>summarizeCandidate(splitData(dataset,'validation'),[],CANDIDATES[0]));
});
