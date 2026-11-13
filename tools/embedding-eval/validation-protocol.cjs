'use strict';
const {CANDIDATES,hash,spaceId,prepareRequest,validateDataset,inScope}=require('./core.cjs');
const {metricsAtThreshold}=require('./analyze-saved.cjs');
const engine=require('./ledger-engine.cjs');
function deepFreeze(value){Object.freeze(value);for(const item of Object.values(value))if(item&&typeof item==='object'&&!Object.isFrozen(item))deepFreeze(item);return value;}
const PROTOCOL=deepFreeze({version:'answerability-validation-v2',runId:'d3-validation-v2',
 maxBudgetMicrosUSD:200000,maxAttempts:192,minIntervalMs:2100,
 expected:{documents:32,queries:64,documentsPerSplit:16,queriesPerSplit:32,positivesPerSplit:16,negativesPerSplit:16,candidatesPerQuery:8},
 thresholds:Array.from({length:71},(_,index)=>(index+25)/100),
 gates:{minRecallAt3:0.90,minMrrAt3:0.85,minNegativeAbstention:0.95,maxOutOfScopeResults:0},
 thresholdRule:'lowest-passing-threshold-per-candidate',
 candidateRule:'calibration-mrr-desc-recall-desc-abstention-desc-price-asc-id-asc',
 holdoutRule:'single-frozen-candidate-no-reselection-after-holdout',
 scope:'synthetic-only-no-production-index-model-change',humanReviewRequiredBeforeProduction:true,releaseApproved:false});
const splitData=(dataset,split)=>({version:dataset.version+':'+split,documents:dataset.documents.filter(d=>d.split===split),queries:dataset.queries.filter(q=>q.split===split)});
const normalized=value=>value.toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function validateIndependentDataset(dataset){
 validateDataset(dataset);
 if(dataset.version!=='news-es-validation-v2'||dataset.documents.length!==32||dataset.queries.length!==64)throw Error('Unexpected independent dataset');
 const docs=new Map(dataset.documents.map(doc=>[doc.id,doc]));const seenText=new Set();const allIds=new Set();
 for(const item of [...dataset.documents,...dataset.queries]){
  if(typeof item.id!=='string'||!item.id||allIds.has(item.id)||!['calibration','validation'].includes(item.split)||typeof item.family!=='string'||!item.family)throw Error('Invalid independent item');
  allIds.add(item.id);const text=normalized(item.text);if(seenText.has(text))throw Error('Duplicate independent text');seenText.add(text);
 }
 for(const doc of dataset.documents){if(new Date(doc.publishedAt+'T00:00:00.000Z').toISOString().slice(0,10)!==doc.publishedAt)throw Error('Invalid date');}
 const bySplit={};
 for(const split of ['calibration','validation']){
  const data=splitData(dataset,split);const cities=new Set(data.documents.map(d=>d.city)),families=new Set(data.documents.map(d=>d.family));
  if(data.documents.length!==16||data.queries.length!==32||cities.size!==2||families.size!==8||data.queries.filter(q=>q.answerable===true).length!==16||data.queries.filter(q=>q.answerable===false).length!==16)throw Error('Unbalanced independent split');
  for(const city of cities)if(data.documents.filter(d=>d.city===city).length!==8||data.queries.filter(q=>q.city===city&&q.answerable).length!==8||data.queries.filter(q=>q.city===city&&!q.answerable).length!==8)throw Error('Unbalanced city');
  for(const family of families){const fd=data.documents.filter(d=>d.family===family),fq=data.queries.filter(q=>q.family===family);if(fd.length!==2||fq.filter(q=>q.answerable).length!==2||fq.filter(q=>!q.answerable).length!==2||new Set([...fd,...fq].map(item=>item.city)).size!==1)throw Error('Unbalanced event family');}
  for(const q of data.queries){
   if(data.documents.filter(d=>inScope(d,q)).length!==8||!families.has(q.family))throw Error('Query scope is too easy or inconsistent');
   if(!Array.isArray(q.evidence)||(q.topicalIds!==undefined&&!Array.isArray(q.topicalIds)))throw Error('Missing evidence annotations');
   if(q.answerable){
    if(!q.relevantIds.length||typeof q.expectedAnswer!=='string'||!q.expectedAnswer.trim()||q.evidence.length<q.relevantIds.length)throw Error('Missing positive evidence');
    for(const id of q.relevantIds)if(!q.evidence.some(e=>e.documentId===id))throw Error('Relevant ID lacks evidence');
   }else if(q.relevantIds.length||q.evidence.length||q.expectedAnswer!==null||typeof q.missingFact!=='string'||q.missingFact.length<20||!Array.isArray(q.topicalIds)||!q.topicalIds.length)throw Error('Missing negative rationale');
   for(const id of [...q.relevantIds,...(q.topicalIds??[])]){const doc=docs.get(id);if(!doc||doc.split!==split||doc.family!==q.family||!inScope(doc,q))throw Error('Cross-split or unsupported reference');}
   for(const e of q.evidence){const doc=docs.get(e.documentId);if(!doc||!q.relevantIds.includes(e.documentId)||typeof e.quote!=='string'||!e.quote.trim()||!doc.text.includes(e.quote))throw Error('Evidence is not a literal document span');}
  }
  bySplit[split]={cities,families};
 }
 for(const key of ['cities','families'])for(const value of bySplit.calibration[key])if(bySplit.validation[key].has(value))throw Error('Split leakage');
 return dataset;
}
function validateReview(dataset,review){
 if(review?.datasetHash!==hash(dataset)||review.status!=='independent-agent-reviewed'||review.humanReviewed!==false||review.documentsReviewed!==32||review.queriesReviewed!==64||review.unanswerableReviewed!==32)throw Error('Label review missing or stale');
}
function taskList(dataset){return CANDIDATES.flatMap(profile=>[
 ...dataset.documents.map(value=>({kind:'document',value})),...dataset.queries.map(value=>({kind:'query',value})),
 ].map(({kind,value})=>{const request=prepareRequest(profile.id,kind,value);return {key:`${profile.id}:${kind}:${value.id}`,dimensions:profile.dimensions,spaceId:spaceId(profile),request,requestHash:hash(request.body),reservation:Math.ceil(profile.maxInputTokens*profile.usdPerMillionInputTokens)};}));}
function makePlan(dataset,review){
 validateIndependentDataset(dataset);validateReview(dataset,review);const tasks=taskList(dataset);
 const candidates=CANDIDATES.map(profile=>({id:profile.id,model:profile.model,dimensions:profile.dimensions,spaceId:spaceId(profile),usdPerMillionInputTokens:profile.usdPerMillionInputTokens,maxInputTokens:profile.maxInputTokens,maxAttempts:dataset.documents.length+dataset.queries.length,reservedMicrosUSD:tasks.filter(t=>t.key.startsWith(profile.id+':')).reduce((sum,t)=>sum+t.reservation,0)}));
 return {protocol:PROTOCOL,protocolHash:hash(PROTOCOL),datasetHash:hash(dataset),reviewHash:hash(review),requestsHash:hash(tasks.map(t=>[t.key,t.requestHash])),
  splitHashes:{calibration:hash(splitData(dataset,'calibration')),validation:hash(splitData(dataset,'validation'))},candidates,maxAttempts:tasks.length,
  reservedMicrosUSD:tasks.reduce((sum,t)=>sum+t.reservation,0),maxBudgetMicrosUSD:200000,
  requiresNewExplicitBudget:true,networkExecuted:false,applicationIndexChanged:false};
}
function makeSpec(dataset,review){const plan=makePlan(dataset,review);return {planHash:hash(plan),datasetHash:plan.datasetHash,maxBudgetMicrosUSD:200000,maxAttempts:192,minIntervalMs:2100,tasks:taskList(dataset)};}
function passes(metrics){return metrics.answerable===16&&metrics.unanswerable===16&&Number.isFinite(metrics.recall)&&metrics.recall>=PROTOCOL.gates.minRecallAt3&&Number.isFinite(metrics.mrr)&&metrics.mrr>=PROTOCOL.gates.minMrrAt3&&Number.isFinite(metrics.negativeAbstention)&&metrics.negativeAbstention>=PROTOCOL.gates.minNegativeAbstention&&metrics.outOfScopeResults===0;}
/** Only receives calibration rows: held-out labels/vectors cannot influence this selection. */
function calibrate(calibration,rankingsByCandidate){
 if(calibration.documents.length!==16||calibration.queries.length!==32||[...calibration.documents,...calibration.queries].some(item=>item.split!=='calibration'))throw Error('Calibration-only input required');
 const fits=CANDIDATES.map(profile=>{
  const rankings=rankingsByCandidate[profile.id];if(!Array.isArray(rankings))throw Error('Missing candidate calibration');
  const trials=PROTOCOL.thresholds.map(threshold=>({threshold,metrics:metricsAtThreshold(calibration,rankings,threshold,profile.id)}));
  return {candidate:profile.id,spaceId:spaceId(profile),price:profile.usdPerMillionInputTokens,passing:trials.find(t=>passes(t.metrics))??null};
 });
 const eligible=fits.filter(f=>f.passing).sort((a,b)=>b.passing.metrics.mrr-a.passing.metrics.mrr||b.passing.metrics.recall-a.passing.metrics.recall||b.passing.metrics.negativeAbstention-a.passing.metrics.negativeAbstention||a.price-b.price||a.candidate.localeCompare(b.candidate));
 const best=eligible[0];return {status:best?'calibration_eligible':'calibration_blocked',calibrationHash:hash(calibration),fits,
  selected:best?{candidate:best.candidate,spaceId:best.spaceId,threshold:best.passing.threshold,metrics:best.passing.metrics}:null,
  validationEvaluated:false,releaseApproved:false};
}
function rankSplit(dataset,ledger,split,profile){
 const data=splitData(dataset,split);
 return data.queries.map(query=>{const q=ledger.vectors[`${profile.id}:query:${query.id}`];
  const ranked=data.documents.filter(doc=>inScope(doc,query)).map(doc=>{const d=ledger.vectors[`${profile.id}:document:${doc.id}`];return {id:doc.id,score:q.reduce((sum,value,i)=>sum+value*d[i],0)};});
  return {queryId:query.id,ranked};});
}
function freezeCalibration(dataset,review,ledger){
 const plan=makePlan(dataset,review),spec=makeSpec(dataset,review);engine.validateLedger(spec,ledger,ledger.budgetMicrosUSD);
 if(ledger.attempts.length!==spec.maxAttempts||ledger.attempts.some(a=>a.status!=='completed'))throw Error('Complete independent ledger required');
 const ranking=Object.fromEntries(CANDIDATES.map(profile=>[profile.id,rankSplit(dataset,ledger,'calibration',profile)]));
 const calibration=calibrate(splitData(dataset,'calibration'),ranking);
 if(!calibration.selected)return {status:'calibration_blocked',calibration,validationEvaluated:false,releaseApproved:false};
 const body={version:PROTOCOL.version,planHash:hash(plan),protocolHash:hash(PROTOCOL),datasetHash:hash(dataset),sourceLedgerHash:hash(ledger),selected:calibration.selected};
 return {status:'calibration_eligible',calibration,freeze:{...body,freezeId:hash(body)},validationEvaluated:false,releaseApproved:false};
}
function evaluateHeldout(dataset,review,ledger,freeze){
 const expected=freezeCalibration(dataset,review,ledger);
 if(!expected.freeze||hash(expected.freeze)!==hash(freeze))throw Error('Valid frozen calibration selection required');
 const profile=CANDIDATES.find(p=>p.id===freeze.selected.candidate);
 const metrics=metricsAtThreshold(splitData(dataset,'validation'),rankSplit(dataset,ledger,'validation',profile),freeze.selected.threshold,profile.id);
 return {status:passes(metrics)?'validation_passed_limited_synthetic':'validation_failed',freezeId:freeze.freezeId,selected:freeze.selected,
  validationMetrics:metrics,sourceExecutionMode:ledger.executionMode,validationEvaluated:true,reselectionAllowed:false,independentOfThresholdSelection:true,populationAccuracyCertified:false,releaseApproved:false,newProviderRequests:0};
}
module.exports={PROTOCOL,validateIndependentDataset,validateReview,splitData,taskList,makePlan,makeSpec,passes,calibrate,rankSplit,freezeCalibration,evaluateHeldout};
