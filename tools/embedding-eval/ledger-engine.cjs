'use strict';
const {performance}=require('node:perf_hooks');
const {hash}=require('./core.cjs');
const HASH=/^[0-9a-f]{64}$/;
const MODEL_URL=/^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/(gemini-embedding-001|gemini-embedding-2):embedContent$/;
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value));
const own=(value,key)=>Object.hasOwn(value,key);
const exactKeys=(value,allowed)=>record(value)&&Object.keys(value).every(key=>allowed.includes(key));
const positive=value=>Number.isSafeInteger(value)&&value>0;

function normalizeVector(values,dimensions) {
 if(dimensions!==768||!Array.isArray(values)||values.length!==dimensions||values.some(value=>!Number.isFinite(value)))throw Error('INVALID_VECTOR');
 const norm=Math.hypot(...values);if(!Number.isFinite(norm)||norm===0)throw Error('INVALID_VECTOR');
 return values.map(value=>value/norm);
}

/** Validate all requests before the first reservation, write or network effect. */
function validateSpec(spec) {
 if(!record(spec)||!HASH.test(spec.planHash)||!HASH.test(spec.datasetHash)||!positive(spec.maxBudgetMicrosUSD)||
  !positive(spec.maxAttempts)||!Number.isSafeInteger(spec.minIntervalMs)||spec.minIntervalMs<0||
  !Array.isArray(spec.tasks)||spec.tasks.length!==spec.maxAttempts)throw Error('INVALID_EVALUATION_SPEC');
 const seen=new Set();let reserved=0;
 for(const task of spec.tasks) {
  if(!record(task)||typeof task.key!=='string'||!task.key||task.key.length>200||seen.has(task.key)||
   task.dimensions!==768||!HASH.test(task.spaceId)||!HASH.test(task.requestHash)||!positive(task.reservation))throw Error('INVALID_EVALUATION_TASK');
  const request=task.request;
  if(!exactKeys(request,['url','body','spaceId','networkExecuted'])||typeof request.url!=='string')throw Error('INVALID_EVALUATION_REQUEST');
  const model=MODEL_URL.exec(request.url)?.[1];
  if(!model||!exactKeys(request.body,['model','outputDimensionality','taskType','content'])||request.body.model!=='models/'+model||
   request.body.outputDimensionality!==task.dimensions||
   (own(request,'spaceId')&&request.spaceId!==task.spaceId)||
   (own(request,'networkExecuted')&&request.networkExecuted!==false))throw Error('INVALID_EVALUATION_REQUEST');
  const body=request.body;
  if(model==='gemini-embedding-001'?!['RETRIEVAL_DOCUMENT','RETRIEVAL_QUERY'].includes(body.taskType):own(body,'taskType'))throw Error('INVALID_EVALUATION_REQUEST');
  if(!exactKeys(body.content,['parts'])||!Array.isArray(body.content.parts)||body.content.parts.length!==1||
   !exactKeys(body.content.parts[0],['text'])||typeof body.content.parts[0].text!=='string'||!body.content.parts[0].text.trim()||
   Buffer.byteLength(body.content.parts[0].text,'utf8')>1000||hash(body)!==task.requestHash)throw Error('INVALID_EVALUATION_REQUEST');
  seen.add(task.key);reserved+=task.reservation;
  if(!Number.isSafeInteger(reserved)||reserved>spec.maxBudgetMicrosUSD)throw Error('INVALID_PILOT_BUDGET');
 }
 return reserved;
}

function createLedger(spec,budgetMicrosUSD,executionMode='simulated') {
 const reservation=validateSpec(spec);
 if(!['simulated','live'].includes(executionMode))throw Error('INVALID_EXECUTION_MODE');
 if(!positive(budgetMicrosUSD)||budgetMicrosUSD<reservation||budgetMicrosUSD>spec.maxBudgetMicrosUSD)throw Error('INVALID_PILOT_BUDGET');
 return {version:1,executionMode,planHash:spec.planHash,datasetHash:spec.datasetHash,budgetMicrosUSD,maxAttempts:spec.maxAttempts,attempts:[],vectors:{}};
}

function validateLedger(spec,ledger,budgetMicrosUSD) {
 if(!exactKeys(ledger,['version','executionMode','planHash','datasetHash','budgetMicrosUSD','maxAttempts','attempts','vectors']))throw Error('INVALID_LEDGER');
 const template=createLedger(spec,budgetMicrosUSD,ledger.executionMode);
 for(const key of ['version','executionMode','planHash','datasetHash','budgetMicrosUSD','maxAttempts'])if(ledger[key]!==template[key])throw Error('LEDGER_MISMATCH');
 if(!Array.isArray(ledger.attempts)||!record(ledger.vectors))throw Error('INVALID_LEDGER');
 if(ledger.attempts.length>spec.maxAttempts)throw Error('BUDGET_EXCEEDED');
 const allowed=new Map(spec.tasks.map(task=>[task.key,task]));const completed=new Set();let reserved=0;
 for(const [index,attempt]of ledger.attempts.entries()) {
  if(!exactKeys(attempt,['key','requestHash','spaceId','reservation','status','httpStatus','latencyMs']))throw Error('INVALID_LEDGER');
  const task=spec.tasks[index];
  if(task.key!==attempt.key)throw Error('INVALID_LEDGER_ORDER');
  if(attempt.requestHash!==task.requestHash||attempt.spaceId!==task.spaceId||attempt.reservation!==task.reservation||
   !['reserved','completed','failed'].includes(attempt.status))throw Error('INVALID_LEDGER');
  if(own(attempt,'httpStatus')&&attempt.httpStatus!==null&&(!Number.isInteger(attempt.httpStatus)||attempt.httpStatus<100||attempt.httpStatus>599))throw Error('INVALID_LEDGER');
  if(own(attempt,'latencyMs')&&(!Number.isFinite(attempt.latencyMs)||attempt.latencyMs<0))throw Error('INVALID_LEDGER');
  reserved+=attempt.reservation;if(attempt.status==='completed')completed.add(attempt.key);
 }
 if(!Number.isSafeInteger(reserved)||reserved>ledger.budgetMicrosUSD)throw Error('BUDGET_EXCEEDED');
 for(const [key,values]of Object.entries(ledger.vectors)) {
  const task=allowed.get(key);if(!task||!completed.has(key))throw Error('INVALID_LEDGER');
  normalizeVector(values,task.dimensions);
  if(Math.abs(Math.hypot(...values)-1)>1e-6)throw Error('INVALID_LEDGER_VECTOR_NORM');
 }
 for(const key of completed)if(!own(ledger.vectors,key))throw Error('INVALID_LEDGER');
 return reserved;
}

/** Reservations are durable before dispatch; uncertain or failed attempts never retry implicitly. */
async function executeEvaluation({spec,ledger,budgetMicrosUSD,save,fetchImpl,apiKey,now=()=>performance.now(),wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),onProgress}) {
 if(typeof save!=='function'||typeof fetchImpl!=='function'||typeof apiKey!=='string'||!apiKey||typeof now!=='function'||typeof wait!=='function'||
  (onProgress!==undefined&&typeof onProgress!=='function'))throw Error('EXPLICIT_EXECUTION_CONTEXT_REQUIRED');
 let reserved=validateLedger(spec,ledger,budgetMicrosUSD);
 if(ledger.attempts.some(attempt=>attempt.status!=='completed'))throw Error('UNCERTAIN_OR_FAILED_ATTEMPT_REQUIRES_REVIEW');
 // Reviewed tasks are immutable snapshots, including URLs and bodies, across asynchronous hooks.
 const approved=structuredClone(spec);
 const persist=async()=>{try{await save(structuredClone(ledger));}catch{throw Error('LEDGER_PERSISTENCE_FAILED');}};
 let clock=-Infinity;
 const readClock=()=>{
  let value;try{value=now();}catch{throw Error('INVALID_MONOTONIC_CLOCK');}
  if(!Number.isFinite(value)||value<clock)throw Error('INVALID_MONOTONIC_CLOCK');clock=value;return value;
 };
 // Prior request start times are deliberately not portable across processes: resume conservatively waits once.
 let previousStart=ledger.attempts.length&&ledger.attempts.length<approved.tasks.length?readClock():null;
 for(let index=ledger.attempts.length;index<approved.tasks.length;index++) {
  const task=approved.tasks[index];
  validateLedger(approved,ledger,budgetMicrosUSD);
  if(ledger.attempts.some(attempt=>attempt.status!=='completed'))throw Error('UNCERTAIN_OR_FAILED_ATTEMPT_REQUIRES_REVIEW');
  if(previousStart!==null&&approved.minIntervalMs>0) {
   let current=readClock();
   while(current-previousStart<approved.minIntervalMs) {
    try{await wait(Math.ceil(approved.minIntervalMs-current+previousStart));}catch{throw Error('EVALUATION_WAIT_FAILED');}
    const next=readClock();
    // Early timer wakeups can wait again; broken injected clocks cannot spin or bypass pacing.
    if(next<=current)throw Error('PACING_INTERVAL_NOT_ELAPSED');
    current=next;
   }
  }
  if(ledger.attempts.length>=approved.maxAttempts||reserved+task.reservation>budgetMicrosUSD)throw Error('BUDGET_EXCEEDED');
  const attempt={key:task.key,requestHash:task.requestHash,spaceId:task.spaceId,reservation:task.reservation,status:'reserved'};
  ledger.attempts.push(attempt);reserved+=task.reservation;
  await persist();
  validateLedger(approved,ledger,budgetMicrosUSD);
  const startedAt=readClock();previousStart=startedAt;
  let values;
  try {
   const response=await fetchImpl(task.request.url,{method:'POST',redirect:'error',
    headers:{'Content-Type':'application/json','x-goog-api-key':apiKey},body:JSON.stringify(task.request.body),signal:AbortSignal.timeout(12000)});
   attempt.httpStatus=Number.isInteger(response.status)&&response.status>=100&&response.status<=599?response.status:null;
   if(!response.ok)throw Error('PROVIDER_REJECTED');
   const body=await response.json();values=normalizeVector(body?.embedding?.values,task.dimensions);
   attempt.latencyMs=Math.max(0,readClock()-startedAt);
  } catch {
   attempt.status='failed';
   try{attempt.latencyMs=Math.max(0,readClock()-startedAt);}catch{attempt.latencyMs=0;}
   await persist();throw Error('PROVIDER_ATTEMPT_FAILED_NO_AUTOMATIC_RETRY');
  }
  attempt.status='completed';Object.defineProperty(ledger.vectors,task.key,{value:values,enumerable:true,writable:true,configurable:true});
  try{await persist();}catch(error){
   // Neither a durable resume nor reuse of this in-memory ledger can skip the uncertain write.
   attempt.status='reserved';delete ledger.vectors[task.key];throw error;
  }
  if(onProgress)try{await onProgress({completed:ledger.attempts.length,total:approved.maxAttempts,key:task.key,reservedMicrosUSD:reserved});}
   catch{throw Error('PROGRESS_CALLBACK_FAILED');}
 }
 return ledger;
}
module.exports={normalizeVector,createLedger,validateLedger,executeEvaluation};
