'use strict';
const fs=require('node:fs');const {CANDIDATES,hash}=require('./core.cjs');const engine=require('./ledger-engine.cjs');
const {metricsAtThreshold}=require('./analyze-saved.cjs');
const {PROTOCOL,makeSpec,splitData,rankSplit,passes}=require('./validation-protocol.cjs');
function summarizeCandidate(calibration,rankings,profile){
 if([...calibration.documents,...calibration.queries].some(item=>item.split!=='calibration'))throw Error('Calibration-only analysis required');
 const trials=PROTOCOL.thresholds.map(threshold=>({threshold,metrics:metricsAtThreshold(calibration,rankings,threshold,profile.id)}));
 const recoveryPass=trials.filter(t=>t.metrics.recall>=PROTOCOL.gates.minRecallAt3&&t.metrics.mrr>=PROTOCOL.gates.minMrrAt3&&t.metrics.outOfScopeResults===0)
  .sort((a,b)=>b.metrics.negativeAbstention-a.metrics.negativeAbstention||b.metrics.recall-a.metrics.recall||b.metrics.mrr-a.metrics.mrr||a.threshold-b.threshold);
 const negativePass=trials.find(t=>t.metrics.negativeAbstention>=PROTOCOL.gates.minNegativeAbstention&&t.metrics.outOfScopeResults===0)??null;
 const rows=calibration.queries.map(q=>{const ranking=rankings.find(row=>row.queryId===q.id);const best=[...ranking.ranked].sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id))[0];return {queryId:q.id,answerable:q.answerable,bestScore:best?.score??-1,topDocumentId:best?.id??null};});
 const concise=t=>t?{threshold:t.threshold,recallAt3:t.metrics.recall,mrrAt3:t.metrics.mrr,negativeAbstention:t.metrics.negativeAbstention}:null;
 return {candidate:profile.id,anyThresholdPassesAllGates:trials.some(t=>passes(t.metrics)),
  atOriginalThreshold:concise(trials[0]),bestNegativeRejectionWithRecoveryGates:concise(recoveryPass[0]),firstThresholdPassingNegativeGate:concise(negativePass),
  positiveBestScoreMinimum:Math.min(...rows.filter(r=>r.answerable).map(r=>r.bestScore)),negativeBestScoreMaximum:Math.max(...rows.filter(r=>!r.answerable).map(r=>r.bestScore)),
  highestScoringUnsupportedQuestions:rows.filter(r=>!r.answerable).sort((a,b)=>b.bestScore-a.bestScore).slice(0,3),
  trials:trials.map(concise)};
}
function analyzeCalibration(dataset,review,ledger){
 const spec=makeSpec(dataset,review);engine.validateLedger(spec,ledger,ledger.budgetMicrosUSD);
 if(ledger.attempts.length!==spec.maxAttempts||ledger.attempts.some(a=>a.status!=='completed'))throw Error('Complete source ledger required');
 const calibration=splitData(dataset,'calibration');
 return {protocolHash:hash(PROTOCOL),datasetHash:hash(dataset),sourceExecutionMode:ledger.executionMode,newProviderRequests:0,
  validationEvaluated:false,selectionChanged:false,releaseApproved:false,
  candidates:CANDIDATES.map(profile=>summarizeCandidate(calibration,rankSplit(dataset,ledger,'calibration',profile),profile))};
}
if(require.main===module){try{
 const file=process.argv[2];if(!file||process.argv.length!==3||fs.statSync(file).size>4*1024*1024)throw Error('Invalid source');
 console.log(JSON.stringify(analyzeCalibration(require('./fixtures/news-es-validation-v2.json'),require('./fixtures/news-es-validation-v2.review.json'),JSON.parse(fs.readFileSync(file,'utf8'))),null,2));
}catch{console.error('Calibration-only analysis failed. No provider requests or held-out metrics were produced.');process.exitCode=1;}}
module.exports={summarizeCandidate,analyzeCalibration};
