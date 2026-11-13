'use strict';
const fs=require('node:fs');
const {CANDIDATES,hash,inScope,score}=require('./core.cjs');
const {validateLedger}=require('./live.cjs');
function metricsAtThreshold(dataset,rankings,threshold,system) {
 if(!Number.isFinite(threshold)||threshold<0||threshold>1)throw Error('Invalid threshold');
 const rows=rankings.map(row=>{
  if(!Array.isArray(row.ranked)||row.ranked.some(item=>!Number.isFinite(item.score)))throw Error('Invalid scores');
  const ids=[...row.ranked].sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).filter(item=>item.score>=threshold).map(item=>item.id);
  return {queryId:row.queryId,ids,abstained:ids.length===0};
 });
 return score(dataset,{datasetHash:hash(dataset),system,rows});
}
function analyze(dataset,ledger,thresholds=[0.25,0.4,0.5,0.6,0.7,0.8,0.9]) {
 validateLedger(dataset,ledger,ledger.budgetMicrosUSD);
 if(ledger.attempts.length!==ledger.maxAttempts||ledger.attempts.some(a=>a.status!=='completed'))throw Error('Incomplete source run');
 const analyses=CANDIDATES.map(profile=>{
  const rankings=dataset.queries.map(query=>{
   const q=ledger.vectors[`${profile.id}:query:${query.id}`];
   const ranked=dataset.documents.filter(doc=>inScope(doc,query)).map(doc=>{
    const d=ledger.vectors[`${profile.id}:document:${doc.id}`];
    return {id:doc.id,score:q.reduce((sum,value,index)=>sum+value*d[index],0)};
   }).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
   return {queryId:query.id,answerable:query.relevantIds.length>0,ranked};
  });
  const positives=rankings.filter(row=>row.answerable),negatives=rankings.filter(row=>!row.answerable);
  return {candidate:profile.id,minPositiveBestScore:Math.min(...positives.map(row=>row.ranked[0]?.score??-1)),
   maxNegativeBestScore:Math.max(...negatives.map(row=>row.ranked[0]?.score??-1)),
   answerableWithOneCandidate:positives.filter(row=>row.ranked.length===1).length,
   answerableWithAtMostThreeCandidates:positives.filter(row=>row.ranked.length<=3).length,
   sensitivity:thresholds.map(threshold=>({threshold,metrics:metricsAtThreshold(dataset,rankings,threshold,profile.id)}))};
 });
 return {datasetHash:hash(dataset),sourceExecutionMode:ledger.executionMode,newProviderRequests:0,
  postHoc:true,independentValidation:false,releaseApproved:false,analyses};
}
if(require.main===module){try{
 const file=process.argv[2];if(!file||process.argv.length!==3||fs.statSync(file).size>4*1024*1024)throw Error('Invalid source file');
 const dataset=require('./fixtures/news-es-v1.json');
 console.log(JSON.stringify(analyze(dataset,JSON.parse(fs.readFileSync(file,'utf8'))),null,2));
}catch{console.error('Saved-run analysis failed. No provider request was made.');process.exitCode=1;}}
module.exports={analyze,metricsAtThreshold};
