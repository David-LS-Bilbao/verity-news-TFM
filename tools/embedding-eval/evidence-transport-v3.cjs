"use strict";
const {performance}=require('node:perf_hooks');
const {hash}=require('./core.cjs');
const PROFILE=Object.freeze({model:'gemini-2.5-flash-lite',inputMicrosPerMillion:100000,outputMicrosPerMillion:400000,maxInputTokens:8192,maxOutputTokens:1024});
const MAX_ATTEMPTS=128, MAX_BUDGET=200000;
const ACTIVE_LEDGERS=new WeakSet();
const RESERVATION=Math.ceil((PROFILE.maxInputTokens*PROFILE.inputMicrosPerMillion+PROFILE.maxOutputTokens*PROFILE.outputMicrosPerMillion)/1e6);
function requestBody(stage,payload,prompts){
 if(!['proposal','verification'].includes(stage)||!payload||Object.keys(payload).sort().join(',')!=='input,systemInstruction'||payload.systemInstruction!==prompts[stage])throw Error('Invalid request');
 const input=JSON.stringify(payload.input),system=payload.systemInstruction;
 // UTF-8 byte ceiling plus 1024 tokens reserved for message framing; no tools, files or cache.
 if(typeof system!=='string'||!system||Buffer.byteLength(system+input,'utf8')>PROFILE.maxInputTokens-1024)throw Error('Input ceiling exceeded');
 return {systemInstruction:{parts:[{text:system}]},contents:[{role:'user',parts:[{text:input}]}],generationConfig:{temperature:0,candidateCount:1,maxOutputTokens:PROFILE.maxOutputTokens,responseMimeType:'application/json',thinkingConfig:{thinkingBudget:0}}};
}
class SafeTransportFailure extends Error {
 constructor(code){super('Evidence transport failure');this.code=code;}
}
const failure=code=>new SafeTransportFailure(code);
async function readJson(response){
 if(!response.ok){await response.body?.cancel().catch(()=>{});throw failure('http_error');}
 if(!response.body||!response.headers.get('content-type')?.toLowerCase().includes('application/json'))throw failure('invalid_content_type');
 const reader=response.body.getReader();let size=0;const chunks=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536)throw failure('response_too_large');chunks.push(Buffer.from(value));}}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 let result;try{result=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw failure('invalid_response_json');}
 if(result?.promptFeedback?.blockReason)throw failure('blocked_response');
 if(!Array.isArray(result?.candidates)||result.candidates.length!==1)throw failure('invalid_candidates');
 const candidate=result.candidates[0];
 if(candidate?.finishReason!=='STOP')throw failure('incomplete_response');
 if(!Array.isArray(candidate.content?.parts)||candidate.content.parts.length!==1||!candidate.content.parts[0]||Object.keys(candidate.content.parts[0]).join(',')!=='text'||typeof candidate.content.parts[0].text!=='string')throw failure('invalid_response_parts');
 let value;try{value=JSON.parse(candidate.content.parts[0].text);}catch{throw failure('invalid_model_json');}
 return {value,usage:result.usageMetadata};
}
function executionLimits(limits={maxAttempts:MAX_ATTEMPTS,budgetMicrosUSD:MAX_BUDGET}){
 if(!limits||typeof limits!=='object'||Array.isArray(limits)||![Object.prototype,null].includes(Object.getPrototypeOf(limits))||Object.getOwnPropertySymbols(limits).length)throw Error('Invalid execution limits');
 const keys=Object.getOwnPropertyNames(limits);
 if(keys.length!==2||!keys.every(key=>['maxAttempts','budgetMicrosUSD'].includes(key)&&Object.hasOwn(Object.getOwnPropertyDescriptor(limits,key),'value')))throw Error('Invalid execution limits');
 const {maxAttempts,budgetMicrosUSD}=limits;
 if(!Number.isSafeInteger(maxAttempts)||maxAttempts<1||maxAttempts>MAX_ATTEMPTS||!Number.isSafeInteger(budgetMicrosUSD)||budgetMicrosUSD<RESERVATION*maxAttempts||budgetMicrosUSD>MAX_BUDGET)throw Error('Invalid execution limits');
 return Object.freeze({maxAttempts,budgetMicrosUSD});
}
/** Only whitelisted scalar counters are retained, including on rejection. No raw metadata values. */
function inspectUsage(usage){
 const fields=['promptTokenCount','candidatesTokenCount','thoughtsTokenCount','totalTokenCount','toolUsePromptTokenCount','cachedContentTokenCount'];
 const plain=usage!==null&&typeof usage==='object'&&!Array.isArray(usage)&&[Object.prototype,null].includes(Object.getPrototypeOf(usage));
 const counters={};
 for(const key of fields){
  const descriptor=plain?Object.getOwnPropertyDescriptor(usage,key):undefined;
  if(!descriptor){counters[key]={state:'missing'};continue;}
  const value=Object.hasOwn(descriptor,'value')?descriptor.value:undefined;
  counters[key]=Number.isSafeInteger(value)&&value>=0?{state:'integer',value}:{state:value===null?'null':'invalid'};
 }
 const snapshot={metadataPresent:plain,counters,unknownFieldCount:plain?Object.keys(usage).filter(key=>!fields.includes(key)).length:0};
 let violation=null;
 const valid=key=>counters[key].state==='integer';
 const optionalZero=key=>counters[key].state==='missing'||(valid(key)&&counters[key].value===0);
 const thoughts=counters.thoughtsTokenCount.state==='missing'?0:counters.thoughtsTokenCount.value;
 if(!plain)violation='missing_or_invalid_usage_metadata';
 else if(!valid('promptTokenCount'))violation='invalid_prompt_token_count';
 else if(counters.promptTokenCount.value>PROFILE.maxInputTokens)violation='input_token_ceiling_exceeded';
 else if(!valid('candidatesTokenCount'))violation='invalid_candidates_token_count';
 else if(counters.thoughtsTokenCount.state!=='missing'&&!valid('thoughtsTokenCount'))violation='invalid_thoughts_token_count';
 else if(!valid('totalTokenCount'))violation='invalid_total_token_count';
 else if(!optionalZero('toolUsePromptTokenCount'))violation='unexpected_tool_usage';
 else if(!optionalZero('cachedContentTokenCount'))violation='unexpected_cache_usage';
 else if(counters.candidatesTokenCount.value+thoughts>PROFILE.maxOutputTokens)violation='combined_output_token_ceiling_exceeded';
 else if(counters.totalTokenCount.value!==counters.promptTokenCount.value+counters.candidatesTokenCount.value+thoughts)violation='inconsistent_total_token_count';
 else if(counters.totalTokenCount.value>PROFILE.maxInputTokens+PROFILE.maxOutputTokens)violation='total_token_ceiling_exceeded';
 const warnings=valid('thoughtsTokenCount')&&thoughts>0?['thinking_budget_zero_drift']:[];
 return {snapshot,violation,warnings};
}

function freshLedger(planHash,limits){if(!/^[a-f0-9]{64}$/.test(planHash))throw Error('Invalid plan');const bound=executionLimits(limits);return {version:'evidence-live/v1',planHash,executionMode:'live',maxAttempts:bound.maxAttempts,budgetMicrosUSD:bound.budgetMicrosUSD,attempts:[],results:[]};}
function createBudgetedTransport({caseId,caseHash,ledger,save,fetchImpl,apiKey,prompts,limits,wait=ms=>new Promise(r=>setTimeout(r,ms)),now=()=>performance.now()}){
 if(!caseId||!caseHash||!ledger||typeof save!=='function'||typeof fetchImpl!=='function'||typeof apiKey!=='string'||!apiKey||!prompts)throw Error('Explicit execution context required');
 const bound=executionLimits(limits);
 const checkBudget=()=>{
  if(ledger.executionMode!=='live'||ledger.budgetMicrosUSD!==bound.budgetMicrosUSD||ledger.maxAttempts!==bound.maxAttempts||!Array.isArray(ledger.attempts)||ledger.attempts.some(a=>a.status!=='completed'||!Number.isSafeInteger(a.reservation)||a.reservation<1)||ledger.attempts.length>=bound.maxAttempts||ledger.attempts.reduce((n,a)=>n+a.reservation,0)+RESERVATION>bound.budgetMicrosUSD)throw Error('Budget or uncertain attempt');
 };
 let active=false;
 return {async generate(stage,payload,signal){
  if(active||ACTIVE_LEDGERS.has(ledger))throw Error('Concurrent request forbidden');active=true;ACTIVE_LEDGERS.add(ledger);
  let attempt,started;
  const persist=async()=>{try{await save(structuredClone(ledger));}catch{throw failure('persistence_failed');}};
  try{
   if(signal?.aborted)throw Error('Aborted');
   checkBudget();
   const prior=ledger.attempts.filter(a=>a.caseId===caseId);
   if(stage==='proposal'?prior.length!==0:stage!=='verification'||prior.length!==1||prior[0].stage!=='proposal')throw Error('No duplicate or reordered attempts');
   const body=requestBody(stage,payload,prompts);
   // Pace every dispatch, including the first. Abort must prevent dispatch after waiting.
   await wait(2100);if(signal?.aborted)throw Error('Aborted');
   checkBudget();
   attempt={caseId,caseHash,stage,requestHash:hash(body),reservation:RESERVATION,status:'reserved'};
   ledger.attempts.push(attempt);await persist();
   if(signal?.aborted)throw failure('aborted');
   started=now();
   let response;try{response=await fetchImpl('https://generativelanguage.googleapis.com/v1beta/models/'+PROFILE.model+':generateContent',{method:'POST',redirect:'error',headers:{'content-type':'application/json','x-goog-api-key':apiKey},body:JSON.stringify(body),signal});}catch{throw failure(signal?.aborted?'aborted':'network_error');}
   attempt.httpStatus=Number.isInteger(response.status)&&response.status>=100&&response.status<=599?response.status:null;
   const parsed=await readJson(response);if(signal?.aborted)throw failure('aborted');
   const u=parsed.usage;
   const inspected=inspectUsage(u);attempt.usageObserved=inspected.snapshot;attempt.usageWarnings=inspected.warnings;
   if(inspected.violation){attempt.usageViolation=inspected.violation;throw failure('unexpected_token_usage');}
   attempt.status='completed';attempt.latencyMs=Math.max(0,now()-started);attempt.usage={promptTokenCount:u.promptTokenCount,candidatesTokenCount:u.candidatesTokenCount,thoughtsTokenCount:u.thoughtsTokenCount??0,totalTokenCount:u.totalTokenCount};
   await persist();return parsed.value;
  }catch(error){
   if(attempt){attempt.status='failed';attempt.failureCode=error instanceof SafeTransportFailure?error.code:(signal?.aborted?'aborted':'transport_error');if(Number.isFinite(started)){try{const elapsed=now()-started;if(Number.isFinite(elapsed)&&elapsed>=0)attempt.latencyMs=elapsed;}catch{}}try{await save(structuredClone(ledger));}catch{}}
   throw Error('Evidence transport stopped');
  }finally{active=false;ACTIVE_LEDGERS.delete(ledger);}
 }};
}
module.exports={PROFILE,RESERVATION,MAX_ATTEMPTS,MAX_BUDGET,requestBody,readJson,inspectUsage,freshLedger,createBudgetedTransport};
