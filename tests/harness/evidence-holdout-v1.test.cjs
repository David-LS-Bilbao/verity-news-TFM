"use strict";
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const protocol=require('../../tools/embedding-eval/evidence-holdout-protocol-v1.cjs');
const runner=require('../../tools/embedding-eval/evidence-holdout-v1.cjs');
function fixture(){const root=fs.mkdtempSync(path.join(os.tmpdir(),'verity-holdout-plan-'));
 for(const file of protocol.FILES){const target=path.join(root,file);fs.mkdirSync(path.dirname(target),{recursive:true});
  // Corpus intentionally is not valid JSON: planning must never parse or inspect it.
  fs.writeFileSync(target,file.includes('node_modules/')?JSON.stringify({version:file.includes('ts-node')?'10.9.2':'5.9.3'}):'OPAQUE_RESERVED_TEXT_DO_NOT_PARSE:'+file);}
 return{root,plan:()=>protocol.makePlan({root,nodeVersion:'v24.11.0'}),close:()=>{const target=path.resolve(root);if(path.dirname(target)!==path.resolve(os.tmpdir())||!path.basename(target).startsWith('verity-holdout-plan-'))throw Error('Fixture cleanup path refused');fs.rmSync(target,{recursive:true,force:true});}};}
function approved(plan){return{decision:'approved-D3-holdout-only',planHash:plan.planHash,candidate:'gemini-001-768',criteriaHash:plan.criteriaHash,retrievalHash:plan.retrievalHash,budgetUSD:'0.10',cumulativeBudgetEUR:'4.00',scope:'one-heldout-evaluation-no-production-cut'};}

test('plan hashes opaque reserved bytes without parsing labels, displaying content, ranking or writing',()=>{
 const x=fixture();try{const before=protocol.FILES.map(file=>fs.readFileSync(path.join(x.root,file)).toString('hex')),plan=x.plan();
  assert.equal(JSON.stringify(plan).includes('OPAQUE_RESERVED_TEXT_DO_NOT_PARSE'),false);assert.equal(plan.reservedDataParsed,false);assert.equal(plan.rankingComputed,false);assert.equal(plan.validationEvaluated,false);assert.equal(plan.networkExecuted,false);assert.equal(plan.budgetStateChanged,false);assert.equal(plan.releaseApproved,false);
  assert.deepEqual(protocol.FILES.map(file=>fs.readFileSync(path.join(x.root,file)).toString('hex')),before);assert.equal(plan.manifest.length,protocol.FILES.length);
 }finally{x.close();}});

test('freeze proposes exactly one candidate and immutable preregistered acceptance criteria',()=>{
 const x=fixture();try{const p=x.plan();assert.equal(p.candidate.id,'gemini-001-768');assert.equal(p.candidate.model,'gemini-embedding-001');assert.equal(p.candidate.dimensions,768);
  assert.deepEqual([p.criteria.positives,p.criteria.negatives,p.criteria.minCorrectPositives,p.criteria.minNegativeAbstentions],[16,16,15,16]);assert.deepEqual([p.criteria.maxUnsupportedAnswers,p.criteria.maxMalformed,p.criteria.maxUnavailable],[0,0,0]);
  assert.equal(p.retrieval.k,3);assert.equal(p.retrieval.reselectionAllowed,false);assert.equal(p.retrieval.newEmbeddingsAllowed,false);assert.equal(p.retrieval.scoreThreshold,null);assert.throws(()=>{p.criteria.minCorrectPositives=0;});assert.equal(p.approval.D3Selection,'pending');
 }finally{x.close();}});

test('64 bounded attempts reserve at most98368microEUR under the unchanged cumulative4EUR guard',()=>{
 const x=fixture();try{const b=x.plan().budget;assert.equal(b.maxAttempts,64);assert.equal(b.maxBudgetMicrosUSD,100000);assert.equal(b.maxReservationMicrosUSD,78656);assert.equal(b.maxReservationMicrosEUR,98368);assert.equal(b.cumulativeCapMicrosEUR,4000000);assert.equal(b.retries,0);assert.equal(b.resetAllowed,false);assert.equal(b.resumeAllowed,false);assert.equal(b.refundAllowed,false);assert.equal(b.fullReservationRetainedOnUnknownCost,true);}finally{x.close();}});

test('any opaque dataset, old-vector, prompt, transport, guard, lock or executor edit changes the review hash',()=>{
 const x=fixture();try{const first=x.plan().planHash;for(const file of ['tools/embedding-eval/fixtures/news-es-validation-v2.json','tmp/phase3/embedding-validation-d3-validation-v2.json','backend/src/infrastructure/external/gemini-evidence.adapter.ts','tools/embedding-eval/evidence-transport-v3.cjs','tools/test-budget/guard.cjs','backend/package-lock.json','tools/embedding-eval/evidence-holdout-v1.cjs']){const target=path.join(x.root,file),old=fs.readFileSync(target);fs.appendFileSync(target,'changed');assert.notEqual(x.plan().planHash,first);fs.writeFileSync(target,old);assert.equal(x.plan().planHash,first);}}finally{x.close();}});

test('review needs the current explicit candidate, criteria, retrieval and both budget bounds',()=>{
 const x=fixture();try{const p=x.plan(),record=approved(p);assert.equal(protocol.validateReviewRecord(p,record).executionEnabled,false);
  for(const change of [{decision:'pending'},{planHash:'0'.repeat(64)},{candidate:'gemini-2-768'},{criteriaHash:'0'.repeat(64)},{retrievalHash:'0'.repeat(64)},{budgetUSD:'0.20'},{cumulativeBudgetEUR:'5.00'},{scope:'production-cut'},{retry:true}])assert.throws(()=>protocol.validateReviewRecord(p,{...record,...change}));
  const stale=x.plan();fs.appendFileSync(path.join(x.root,'backend/package-lock.json'),'stale');assert.throws(()=>protocol.validateReviewRecord(x.plan(),approved(stale)));
 }finally{x.close();}});

test('runtime and ts-node versions are reproducible inputs; wrong runtime cannot approve',()=>{
 const x=fixture();try{const p=x.plan();assert.equal(p.runtime.tsNode,'10.9.2');assert.equal(p.runtime.typescript,'5.9.3');assert.equal(p.runtime.nodeMatches,true);
  const different=protocol.makePlan({root:x.root,nodeVersion:'v22.0.0'});assert.notEqual(different.planHash,p.planHash);assert.throws(()=>protocol.validateReviewRecord(different,approved(different)));
 }finally{x.close();}});

test('unknown/apply/retry/resume commands fail before reading local evidence or credentials',()=>{
 let reads=0;for(const args of [['apply'],['apply','--approved-plan','0'.repeat(64),'--candidate','gemini-001-768'],['retry'],['resume'],['plan','--budget-usd','0.10']])assert.throws(()=>runner.main(args,{makePlan(){reads++;throw Error('should not read');}}));assert.equal(reads,0);
});

test('plan output is deterministic and exposes no generation capability',()=>{
 const x=fixture();try{let output;const p=runner.main(['plan'],{makePlan:x.plan,print:value=>{output=value;}});assert.equal(JSON.parse(output).planHash,p.planHash);assert.equal(p.planHash,x.plan().planHash);assert.equal(p.implementation,'plan-only-no-apply');assert.equal(p.approval.productionCutApproved,false);assert.equal(typeof runner.perform,'undefined');}finally{x.close();}});

test('missing required local evidence fails closed instead of inventing a freeze',()=>{
 const x=fixture();try{fs.unlinkSync(path.join(x.root,'tmp/phase3/embedding-validation-d3-validation-v2.json'));assert.throws(x.plan);}finally{x.close();}});
