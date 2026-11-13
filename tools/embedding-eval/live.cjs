'use strict';
const fs=require('node:fs');const path=require('node:path');
const {CANDIDATES,hash,spaceId,prepareRequest,plan,score,inScope}=require('./core.cjs');
function items(dataset) {return [...dataset.documents.map(value=>({kind:'document',value})),...dataset.queries.map(value=>({kind:'query',value}))];}
function tasks(dataset) {return CANDIDATES.flatMap(profile=>items(dataset).map(item=>{
 const request=prepareRequest(profile.id,item.kind,item.value);
 return {key:`${profile.id}:${item.kind}:${item.value.id}`,profile,item,request,requestHash:hash(request.body),
   reservation:Math.ceil(profile.maxInputTokens*profile.usdPerMillionInputTokens)};
}));}
const engine=require('./ledger-engine.cjs');
const {normalizeVector}=engine;
function legacySpec(dataset) {
 const p=plan(dataset);
 return {planHash:hash(p),datasetHash:hash(dataset),maxBudgetMicrosUSD:100000,maxAttempts:p.maxAttempts,minIntervalMs:0,
  tasks:tasks(dataset).map(task=>({key:task.key,dimensions:task.profile.dimensions,spaceId:spaceId(task.profile),
   request:task.request,requestHash:task.requestHash,reservation:task.reservation}))};
}
function createLedger(dataset,budgetMicrosUSD,executionMode='simulated') {
 return engine.createLedger(legacySpec(dataset),budgetMicrosUSD,executionMode);
}
function validateLedger(dataset,ledger,budgetMicrosUSD) {
 return engine.validateLedger(legacySpec(dataset),ledger,budgetMicrosUSD);
}
async function executeEvaluation({dataset,ledger,budgetMicrosUSD,save,fetchImpl,apiKey}) {
 return engine.executeEvaluation({spec:legacySpec(dataset),ledger,budgetMicrosUSD,save,fetchImpl,apiKey});
}
function results(dataset,ledger) {
 validateLedger(dataset,ledger,ledger.budgetMicrosUSD);
 if(ledger.attempts.length!==ledger.maxAttempts||ledger.attempts.some(a=>a.status!=='completed'))throw Error('INCOMPLETE_EVALUATION');
 const reports=CANDIDATES.map(profile=>{
  const rows=dataset.queries.map(query=>{
   const q=ledger.vectors[`${profile.id}:query:${query.id}`];
   const ranked=dataset.documents.filter(doc=>inScope(doc,query)).map(doc=>{
    const d=ledger.vectors[`${profile.id}:document:${doc.id}`];
    return {id:doc.id,score:q.reduce((sum,value,i)=>sum+value*d[i],0)};
   }).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
   // Fixed exploratory threshold; it is not a production/calibrated abstention policy.
   const ids=ranked.filter(row=>row.score>=0.25).map(row=>row.id);
   return {queryId:query.id,ids,abstained:!ids.length};
  });
  const times=ledger.attempts.filter(a=>a.key.startsWith(profile.id+':')).map(a=>a.latencyMs).filter(Number.isFinite).sort((a,b)=>a-b);
  const percentile=p=>times.length?times[Math.max(0,Math.ceil(p*times.length)-1)]:null;
  return {candidate:profile.id,spaceId:spaceId(profile),exploratoryThreshold:0.25,
   requestLatency:{sampleCount:times.length,medianMs:percentile(0.5),p95Ms:percentile(0.95)},
   metrics:score(dataset,{datasetHash:hash(dataset),system:profile.id,rows})};
 });
 return {planHash:ledger.planHash,datasetHash:ledger.datasetHash,networkExecuted:ledger.executionMode==='live',executionMode:ledger.executionMode,
  attempts:ledger.attempts.length,reservedCostUSD:ledger.attempts.reduce((sum,a)=>sum+a.reservation,0)/1e6,
  actualBilledCostUSD:null,reports,releaseApproved:false};
}
async function main(args,env=process.env) {
 const dataset=require('./fixtures/news-es-v1.json');const p=plan(dataset);const expected=hash(p);
 if(args.length===0) {console.log(JSON.stringify({...p,approvalFingerprint:expected},null,2));return;}
 const flags=new Map();for(let i=0;i<args.length;i+=2){if(!args[i]?.startsWith('--')||!args[i+1]||flags.has(args[i]))throw Error('INVALID_FLAGS');flags.set(args[i],args[i+1]);}
 if(flags.size!==4||flags.get('--apply')!=='yes'||flags.get('--approved-plan')!==expected||!/^[a-z0-9-]{1,40}$/.test(flags.get('--run-id')||''))throw Error('APPROVED_PLAN_REQUIRED');
 const budget=flags.get('--budget-usd')||'';if(!/^(?:0|[1-9][0-9]*)\.[0-9]{1,6}$/.test(budget))throw Error('INVALID_BUDGET');
 const budgetMicrosUSD=Math.round(Number(budget)*1e6);const fresh=createLedger(dataset,budgetMicrosUSD,'live');
 if(!env.GEMINI_API_KEY)throw Error('GEMINI_API_KEY_PROCESS_ENV_REQUIRED');
 const root=path.resolve(__dirname,'../..');const output=path.join(root,'tmp','phase3');fs.mkdirSync(output,{recursive:true});
 if(fs.lstatSync(output).isSymbolicLink())throw Error('INVALID_OUTPUT_DIRECTORY');
 const file=path.join(output,`embedding-pilot-${flags.get('--run-id')}.json`);const lock=file+'.lock';
 const descriptor=fs.openSync(lock,'wx');
 try {
  if(fs.existsSync(file)&&fs.statSync(file).size>4*1024*1024)throw Error('INVALID_LEDGER');
  const ledger=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):fresh;
  if(ledger.executionMode!=='live')throw Error('LIVE_LEDGER_REQUIRED');
  const save=async value=>{
   const temporary=file+'.tmp';const fd=fs.openSync(temporary,'wx',0o600);
   try {fs.writeFileSync(fd,JSON.stringify(value));fs.fsyncSync(fd);} finally {fs.closeSync(fd);}
   fs.renameSync(temporary,file);
  };
  await executeEvaluation({dataset,ledger,budgetMicrosUSD,save,fetchImpl:globalThis.fetch,apiKey:env.GEMINI_API_KEY});
  console.log(JSON.stringify(results(dataset,ledger),null,2));
 } finally {fs.closeSync(descriptor);fs.unlinkSync(lock);}
}
module.exports={createLedger,validateLedger,normalizeVector,executeEvaluation,results,main};
if(require.main===module)main(process.argv.slice(2)).catch(()=>{console.error('Pilot stopped: check approval, process configuration, ledger and reserved budget. No implicit retry; no credentials are printed.');process.exitCode=1;});
