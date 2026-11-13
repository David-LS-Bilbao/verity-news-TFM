'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const fixture=require('../../tools/embedding-eval/fixtures/news-es-v1.json');
const {metricsAtThreshold}=require('../../tools/embedding-eval/analyze-saved.cjs');
test('threshold analysis recomputes recall over every relevant document, not just best score',()=>{
 const dataset={...fixture,queries:[fixture.queries[0]]};
 const ranks=[{queryId:'q01',ranked:[{id:'bilbao-tram-vote',score:0.9},{id:'bilbao-tram-2026',score:0.55}]}];
 const loose=metricsAtThreshold(dataset,ranks,0.25,'fixture');
 const strict=metricsAtThreshold(dataset,ranks,0.6,'fixture');
 assert.equal(loose.recall,1);assert.equal(strict.recall,0.5);assert.equal(strict.mrr,1);
});
test('negative rejection and positive retrieval remain separate metrics',()=>{
 const dataset={...fixture,queries:[fixture.queries[0],fixture.queries[16]]};
 const ranks=[{queryId:'q01',ranked:[{id:'bilbao-tram-vote',score:0.9},{id:'bilbao-tram-2026',score:0.55}]},
  {queryId:'q17',ranked:[{id:'bilbao-tram-vote',score:0.55}]}];
 const result=metricsAtThreshold(dataset,ranks,0.6,'fixture');
 assert.equal(result.recall,0.5);assert.equal(result.negativeAbstention,1);
 assert.equal(result.semanticQualityCertified,false);
});
test('invalid sensitivity inputs fail without silently accepting scores',()=>{
 const dataset={...fixture,queries:[fixture.queries[0]]};
 assert.throws(()=>metricsAtThreshold(dataset,[{queryId:'q01',ranked:[{id:'bilbao-tram-vote',score:NaN}]}],0.6,'fixture'));
 assert.throws(()=>metricsAtThreshold(dataset,[],Infinity,'fixture'));
});
