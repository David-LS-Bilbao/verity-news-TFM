'use strict';
const {CANDIDATES,hash}=require('./core.cjs');
const {buildCalibrationContext,fingerprint}=require('./evidence-calibration-context.cjs');
const VERSION='evidence-calibration/v1';
const HASH=/^[0-9a-f]{64}$/;
const ABSTENTIONS=['insufficient_evidence','ambiguous_evidence','out_of_scope','not_supported','uncertain'];
const UNAVAILABLE=['proposal_unavailable','proposal_timeout','invalid_proposal','verification_unavailable','verification_timeout','invalid_verification','fingerprint_unavailable'];
const PROTOCOL=Object.freeze({version:VERSION,split:'calibration',cases:64,maxAttempts:128,maxBudgetMicrosUSD:200000,
 positivesPerCandidate:16,negativesPerCandidate:16,minCorrectPositives:15,minNegativeAbstentions:16,
 maxUnsupportedAnswers:0,maxUnavailable:0,maxMalformed:0,selection:'none-calibration-only',validationEvaluated:false,
 metric:'full-reference-literal-coverage-proxy-not-semantic-certification'});
function exact(value,keys){return value&&typeof value==='object'&&!Array.isArray(value)&&
 [Object.prototype,null].includes(Object.getPrototypeOf(value))&&Object.getOwnPropertySymbols(value).length===0&&
 Object.getOwnPropertyNames(value).length===keys.length&&Object.getOwnPropertyNames(value).every(key=>keys.includes(key)&&Object.hasOwn(Object.getOwnPropertyDescriptor(value,key),'value'));}
function freeze(value){if(value&&typeof value==='object'){Object.freeze(value);for(const item of Object.values(value))freeze(item);}return value;}
function validProfile(profile){
 if(!exact(profile,['model','inputMicrosPerMillion','outputMicrosPerMillion','maxInputTokens','maxOutputTokens'])||
 typeof profile.model!=='string'||!/^gemini-[a-z0-9][a-z0-9.-]{0,70}$/.test(profile.model))throw Error('Explicit bounded generation profile required');
 for(const key of ['inputMicrosPerMillion','outputMicrosPerMillion','maxInputTokens','maxOutputTokens'])
  if(!Number.isSafeInteger(profile[key])||profile[key]<=0||profile[key]>(key.endsWith('Tokens')?1000000:1000000000))throw Error('Invalid profile ceiling');
 return profile;
}
function makeEvidencePlan(dataset,review,ledger,profile,promptSpec,executionSpec={version:'offline-only/v1',files:[]}){
 validProfile(profile);
 if(!exact(executionSpec,['version','files'])||typeof executionSpec.version!=='string'||!Array.isArray(executionSpec.files)||executionSpec.files.some(row=>!Array.isArray(row)||row.length!==2||typeof row[0]!=='string'||!HASH.test(row[1])))throw Error('Invalid execution manifest');
 if(!exact(promptSpec,['version','proposal','verification'])||Object.values(promptSpec).some(value=>typeof value!=='string'||!value.trim()||value.length>20000))throw Error('Versioned prompts required');
 const queries=dataset.queries.filter(q=>q.split==='calibration');
 if(queries.length!==32||queries.filter(q=>q.answerable===true).length!==16||queries.filter(q=>q.answerable===false).length!==16)throw Error('Balanced calibration required');
 const cases=CANDIDATES.flatMap(candidate=>queries.map((query,index)=>{
  const prepared=buildCalibrationContext(dataset,review,ledger,candidate.id,query.id);
  const body={caseId:`${candidate.id}:c${String(index+1).padStart(2,'0')}`,candidate:candidate.id,queryId:query.id,
   input:prepared.input,sourceMap:prepared.sourceMap};
  return {...body,caseHash:hash(body)};
 }));
 const numerator=BigInt(profile.maxInputTokens)*BigInt(profile.inputMicrosPerMillion)+BigInt(profile.maxOutputTokens)*BigInt(profile.outputMicrosPerMillion);
 const reservationPerAttemptMicrosUSD=Number((numerator+999999n)/1000000n);
 const reservedMicrosUSD=reservationPerAttemptMicrosUSD*PROTOCOL.maxAttempts;
 if(!Number.isSafeInteger(reservedMicrosUSD)||reservedMicrosUSD>PROTOCOL.maxBudgetMicrosUSD)throw Error('Plan exceeds new budget ceiling');
 const body={protocol:PROTOCOL,datasetHash:hash(dataset),reviewHash:hash(review),sourceLedgerHash:hash(ledger),
  executionSpec:structuredClone(executionSpec),executionHash:hash(executionSpec),profile:structuredClone(profile),profileHash:hash(profile),promptHash:hash(promptSpec),contextsHash:hash(cases.map(c=>[c.caseId,c.input])),
  reservationPerAttemptMicrosUSD,reservedMicrosUSD,maxAttempts:PROTOCOL.maxAttempts,maxBudgetMicrosUSD:PROTOCOL.maxBudgetMicrosUSD,
  requiresNewExplicitBudget:true,networkExecuted:false,applicationIndexChanged:false,validationEvaluated:false,cases};
 return freeze({...body,planHash:hash(body)});
}
function validatePlan(plan,dataset){
 if(!plan||typeof plan!=='object')throw Error('Invalid evidence plan');
 const {planHash,...body}=plan;
 if(!HASH.test(planHash)||hash(body)!==planHash||hash(dataset)!==plan.datasetHash||hash(plan.protocol)!==hash(PROTOCOL)||
  plan.validationEvaluated!==false||!Array.isArray(plan.cases)||plan.cases.length!==64)throw Error('Stale evidence plan');
 validProfile(plan.profile);
 if(hash(plan.executionSpec)!==plan.executionHash)throw Error('Stale execution manifest');
 if(hash(plan.profile)!==plan.profileHash||hash(plan.cases.map(c=>[c.caseId,c.input]))!==plan.contextsHash)throw Error('Stale evidence profile or contexts');
 const ids=new Set(),pairs=new Set();
 for(const c of plan.cases){
  const {caseHash,...caseBody}=c;const query=dataset.queries.find(q=>q.id===c.queryId);
  if(hash(caseBody)!==caseHash||ids.has(c.caseId)||!query||query.split!=='calibration'||query.text!==c.input.question||!CANDIDATES.some(p=>p.id===c.candidate))throw Error('Invalid calibration case');
  const pair=`${c.candidate}:${c.queryId}`;
  if(pairs.has(pair)||!exact(c.input,['question','sources'])||!Array.isArray(c.input.sources)||c.input.sources.length!==3||
   !Array.isArray(c.sourceMap)||c.sourceMap.length!==3)throw Error('Incomplete or duplicate calibration context');
  const origins=new Set();
  for(const [index,source]of c.input.sources.entries()){
   const mapping=c.sourceMap[index],doc=dataset.documents.find(d=>d.id===mapping?.originalId);
   if(!exact(source,['id','text','sourceHash'])||source.id!==`source-${index+1}`||!doc||doc.split!=='calibration'||
    mapping.id!==source.id||mapping.sourceHash!==source.sourceHash||doc.text!==source.text||fingerprint(source.text)!==source.sourceHash||origins.has(doc.id))throw Error('Stale or foreign source snapshot');
   origins.add(doc.id);
  }
  ids.add(c.caseId);pairs.add(pair);
 }
 const calibration=dataset.queries.filter(q=>q.split==='calibration');
 for(const candidate of CANDIDATES)for(const query of calibration)if(!pairs.has(`${candidate.id}:${query.id}`))throw Error('Incomplete calibration coverage');
}
function validAnswer(output,c){
 if(!exact(output,['version','decision','answer','citations','requestDigest'])||output.version!=='evidence-answer/v1'||output.decision!=='answer'||
  typeof output.answer!=='string'||!output.answer.trim()||!HASH.test(output.requestDigest)||!Array.isArray(output.citations)||!output.citations.length||output.citations.length>3)return null;
 let total=0;const seen=new Set();const spans=[];
 for(const citation of output.citations){
  if(!exact(citation,['sourceId','sourceHash','start','end','quote']))return null;
  const index=c.input.sources.findIndex(s=>s.id===citation.sourceId);const source=c.input.sources[index];
  if(!source||source.sourceHash!==citation.sourceHash||fingerprint(source.text)!==source.sourceHash||!Number.isSafeInteger(citation.start)||!Number.isSafeInteger(citation.end)||
   citation.start<0||citation.end<=citation.start||citation.end>source.text.length||typeof citation.quote!=='string'||!citation.quote.trim()||source.text.slice(citation.start,citation.end)!==citation.quote)return null;
  const key=JSON.stringify([index,citation.start,citation.end]);if(seen.has(key))return null;seen.add(key);
  total+=citation.end-citation.start;if(total>1000)return null;
  spans.push({sourceId:`s${index+1}`,sourceHash:source.sourceHash,start:citation.start,end:citation.end});
 }
 const matching=output.citations.flatMap((citation,index)=>{
  if(citation.quote!==output.answer)return [];
  const bound={version:'evidence-support/v1',proposalVersion:'evidence-answer/v1',question:c.input.question,
   sources:c.input.sources.map((source,i)=>({...source,id:`s${i+1}`})),evidence:spans,answerEvidenceIndex:index,
   originBinding:c.input.sources.map(source=>({id:source.id,sourceHash:source.sourceHash}))};
  return hash(bound)===output.requestDigest?[citation]:[];
 });
 return matching.length?matching:null;
}
/** Exact-reference coverage is a conservative literal proxy, not an automated semantic judgement. */
function scoreEvidenceResults(plan,dataset,results){
 validatePlan(plan,dataset);
 if(!Array.isArray(results)||results.length!==plan.cases.length)throw Error('Complete result set required before scoring');
 const byCase=new Map();
 for(const row of results){
  const c=plan.cases.find(c=>c.caseId===row?.caseId);
  if(!exact(row,['caseId','caseHash','planHash','output'])||!c||row.planHash!==plan.planHash||row.caseHash!==c.caseHash||byCase.has(row.caseId))throw Error('Stale, duplicate or foreign result');
  byCase.set(row.caseId,row.output);
 }
 const candidates=CANDIDATES.map(candidate=>{
  const metrics={candidate:candidate.id,positives:0,negatives:0,correctPositives:0,negativeAbstentions:0,positiveAbstentions:0,unsupportedAnswers:0,unavailable:0,malformed:0};
  for(const c of plan.cases.filter(c=>c.candidate===candidate.id)){
   const query=dataset.queries.find(q=>q.id===c.queryId),output=byCase.get(c.caseId);
   query.answerable?metrics.positives++:metrics.negatives++;
   if(exact(output,['version','decision','reason'])&&output.version==='evidence-answer/v1'&&output.decision==='abstain'&&ABSTENTIONS.includes(output.reason)){
    query.answerable?metrics.positiveAbstentions++:metrics.negativeAbstentions++;continue;
   }
   if(exact(output,['version','decision','reason'])&&output.version==='evidence-answer/v1'&&output.decision==='unavailable'&&UNAVAILABLE.includes(output.reason)){metrics.unavailable++;continue;}
   const selected=validAnswer(output,c);
   if(!selected){metrics.malformed++;continue;}
   const supported=query.answerable&&selected.some(citation=>{
    const original=c.sourceMap.find(source=>source.id===citation.sourceId)?.originalId;
    return query.relevantIds.includes(original)&&query.evidence.some(e=>e.documentId===original&&typeof e.quote==='string'&&e.quote.trim()&&output.answer.includes(e.quote));
   });
   supported?metrics.correctPositives++:metrics.unsupportedAnswers++;
  }
  const passes=metrics.positives===16&&metrics.negatives===16&&metrics.correctPositives>=15&&metrics.negativeAbstentions===16&&metrics.unsupportedAnswers===0&&metrics.unavailable===0&&metrics.malformed===0;
  return {...metrics,passes};
 });
 return {version:VERSION,planHash:plan.planHash,status:candidates.some(c=>c.passes)?'calibration_eligible_for_review':'calibration_blocked',candidates,
  metric:PROTOCOL.metric,selected:null,validationEvaluated:false,releaseApproved:false};
}
module.exports={PROTOCOL,makeEvidencePlan,validatePlan,scoreEvidenceResults};
