'use strict';
// Explicit, bounded analysis pilot transport. Importing or planning performs no I/O.
const {createHash}=require('node:crypto');
const {openBudget,microsEurReservation}=require('../test-budget/guard.cjs');
const ENDPOINT='https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
const EXPIRES_BEFORE='2026-12-01T00:00:00Z';
const EXPIRY_MS=Date.parse(EXPIRES_BEFORE);
const LIMITS=Object.freeze({maxCalls:12,subcapMicrosEUR:500000,textBytes:64000,requestBytes:300000,responseBytes:1048576,maxOutputTokens:4096,outputReservationHeadroomTokens:1024,inputOverheadTokens:1024,timeoutMs:45000,inputMicrosUSDPerToken:1,outputMicrosUSDPerToken:5});
const hash=value=>createHash('sha256').update(value).digest('hex');
const plain=value=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.getPrototypeOf(value)===Object.prototype;
class PilotError extends Error { constructor(code){super('Analysis pilot refused: '+code);this.name='AnalysisPilotError';this.code='ANALYSIS_PILOT_'+code.toUpperCase();} }
function refused(code){return new PilotError(code);}
function plan(){return{version:'verity-real-analysis-transport/v1',defaultConnects:false,endpoint:ENDPOINT,expiresBefore:EXPIRES_BEFORE,limits:LIMITS,ratePolicy:'conservative reservation ceilings with 1024 output-token headroom; not invoice or guarantee of provider compliance',profile:'text only; thinkingBudget=0; one candidate; bounded output; no tools, media or redirects',budget:'canonical accumulated 4EUR campaign, plus immutable <=0.50EUR run subcap'};}
function config(value){
 if(!plain(value)||!/^[a-zA-Z0-9_-]{1,80}$/.test(value.runId||'')||!/^[a-f0-9]{64}$/.test(value.planHash||''))throw refused('invalid_plan');
 const maxCalls=value.maxCalls??LIMITS.maxCalls,subcapMicrosEUR=value.subcapMicrosEUR??LIMITS.subcapMicrosEUR;
 if(!Number.isSafeInteger(maxCalls)||maxCalls<1||maxCalls>LIMITS.maxCalls||!Number.isSafeInteger(subcapMicrosEUR)||subcapMicrosEUR<1||subcapMicrosEUR>LIMITS.subcapMicrosEUR)throw refused('invalid_limits');
 return Object.freeze({runId:value.runId,planHash:value.planHash,maxCalls,subcapMicrosEUR});
}
function prepare(input,options){
 if(!(typeof input==='string'||input instanceof URL)||!plain(options))throw refused('request_shape');
 let url;try{url=new URL(input);}catch{throw refused('destination');}
 if(url.href!==ENDPOINT||url.username||url.password||url.search||url.hash||options.method!=='POST')throw refused('destination');
 if(Object.keys(options).some(key=>!['method','headers','body','signal','redirect'].includes(key)))throw refused('request_options');
 if(options.signal!==undefined&&!(options.signal instanceof AbortSignal))throw refused('request_options');
 if(options.redirect!==undefined&&!['error','follow'].includes(options.redirect))throw refused('request_options');
 if(typeof options.body!=='string'||Buffer.byteLength(options.body,'utf8')>LIMITS.requestBytes)throw refused('request_size');
 let body;try{body=JSON.parse(options.body);}catch{throw refused('request_json');}
 if(!plain(body)||Object.keys(body).some(key=>!['contents','generationConfig','safetySettings'].includes(key))||!Array.isArray(body.contents)||!body.contents.length||body.contents.length>16)throw refused('text_only');
 let bytes=0,parts=0;
 for(const content of body.contents){
  if(!plain(content)||Object.keys(content).some(key=>!['role','parts'].includes(key))||content.role!=='user'||!Array.isArray(content.parts)||!content.parts.length)throw refused('text_only');
  for(const part of content.parts){if(!plain(part)||Object.keys(part).length!==1||typeof part.text!=='string'||!part.text.length)throw refused('text_only');bytes+=Buffer.byteLength(part.text,'utf8');parts++;if(parts>32||bytes>LIMITS.textBytes)throw refused('input_limit');}
 }
 // Restrict generation config to known, non-grounded text controls. Schema/tool extensions fail closed.
 const generation=body.generationConfig??{};
 if(!plain(generation)||Object.keys(generation).some(key=>!['maxOutputTokens','temperature','topP','topK','responseMimeType','candidateCount','thinkingConfig'].includes(key)))throw refused('generation_config');
 if(generation.candidateCount!==undefined&&generation.candidateCount!==1)throw refused('candidate_limit');
 if(generation.maxOutputTokens!==undefined&&(!Number.isSafeInteger(generation.maxOutputTokens)||generation.maxOutputTokens<1))throw refused('output_limit');
 if(generation.thinkingConfig!==undefined&&(!plain(generation.thinkingConfig)||Object.keys(generation.thinkingConfig).some(key=>!['thinkingBudget','includeThoughts'].includes(key))))throw refused('thinking_config');
 if(body.safetySettings!==undefined&&(!Array.isArray(body.safetySettings)||body.safetySettings.length))throw refused('safety_config');
 for(const key of ['temperature','topP','topK'])if(generation[key]!==undefined&&(!Number.isFinite(generation[key])||generation[key]<0||generation[key]>(key==='temperature'?2:key==='topP'?1:100)))throw refused('generation_config');
 if(generation.responseMimeType!==undefined&&!['application/json','text/plain'].includes(generation.responseMimeType))throw refused('generation_config');
 const maxOutputTokens=Math.min(generation.maxOutputTokens??LIMITS.maxOutputTokens,LIMITS.maxOutputTokens);
 const bounded={...body,generationConfig:{...generation,maxOutputTokens,candidateCount:1,thinkingConfig:{thinkingBudget:0,includeThoughts:false}}};
 const headers=new Headers(options.headers);
 if(headers.get('content-type')!=='application/json'||!headers.get('x-goog-api-key'))throw refused('headers');
 if([...headers.keys()].some(key=>!['content-type','x-goog-api-key','x-goog-api-client'].includes(key)))throw refused('headers');
 const serialized=JSON.stringify(bounded);
 const reserveUSD=(bytes+LIMITS.inputOverheadTokens)*LIMITS.inputMicrosUSDPerToken+(maxOutputTokens+LIMITS.outputReservationHeadroomTokens)*LIMITS.outputMicrosUSDPerToken;
 return{body:serialized,headers,requestHash:hash(ENDPOINT+'\n'+serialized),reservationMicrosEUR:microsEurReservation(reserveUSD),inputBytes:bytes,maxOutputTokens};
}
async function boundedResponse(response){
 if(!(response instanceof Response))throw refused('provider_http');
 if(response.status<200||response.status>=300||response.redirected)throw Object.assign(refused('provider_http'),{status:response.status});
 const length=response.headers.get('content-length');
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>LIMITS.responseBytes))throw refused('response_limit');
 if(!response.body)return new Response(null,{status:response.status,headers:response.headers});
 const reader=response.body.getReader(),chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>LIMITS.responseBytes)throw refused('response_limit');chunks.push(Buffer.from(value));}}
 catch(error){try{await reader.cancel();}catch{}throw error;}
 finally{reader.releaseLock();}
 return new Response(Buffer.concat(chunks,size),{status:response.status,headers:response.headers});
}
function createTransport(value,dependencies={}){
 const settings=config(value),now=dependencies.now??Date.now;
 function checkClock(){
  let instant;try{if(typeof now!=='function')throw Error();instant=now();}catch{throw refused('invalid_clock');}
  if(!Number.isSafeInteger(instant)||instant<0)throw refused('invalid_clock');
  if(instant>=EXPIRY_MS)throw refused('expired_model_profile');
 }
 checkClock();
 const budget=dependencies.budget??openBudget(),underlying=dependencies.fetch??globalThis.fetch;
 if(typeof underlying!=='function'||typeof budget?.dispatch!=='function')throw refused('dependencies');
 let calls=0,reservedMicrosEUR=0,terminal=false,busy=false,installed=false,restored=false,controller=null,originalFetch=null;const restores=[];
 const inspect=()=>({version:'verity-real-analysis-run/v1',expiresBefore:EXPIRES_BEFORE,runId:settings.runId,planHash:settings.planHash,calls,reservedMicrosEUR,maxCalls:settings.maxCalls,subcapMicrosEUR:settings.subcapMicrosEUR,stopped:terminal||restored,installed});
 async function fetch(input,options){
  if(terminal||restored)throw refused('stopped');
  try{checkClock();}catch(error){terminal=true;throw error;}
  if(busy)throw refused('concurrent_request');
  let request;try{request=prepare(input,options);}catch(error){terminal=true;throw error instanceof PilotError?error:refused('request_shape');}
  if(calls>=settings.maxCalls||reservedMicrosEUR+request.reservationMicrosEUR>settings.subcapMicrosEUR){terminal=true;throw refused('run_cap');}
  if(options.signal?.aborted){terminal=true;throw refused('cancelled');}
  busy=true;calls++;reservedMicrosEUR+=request.reservationMicrosEUR;controller=new AbortController();
  const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(LIMITS.timeoutMs),...(options.signal?[options.signal]:[])]);
  try{
   return await budget.dispatch({attemptId:'real-analysis:'+settings.runId+':'+calls,planHash:settings.planHash,requestHash:request.requestHash,reservationMicrosEUR:request.reservationMicrosEUR},async()=>{
    const response=await underlying(ENDPOINT,{method:'POST',headers:request.headers,body:request.body,redirect:'error',signal});
    return boundedResponse(response);
   });
  }catch(error){terminal=true;if(error instanceof PilotError)throw error;throw refused('request_or_accounting_failed');}
  finally{busy=false;controller=null;}
 }
 function install(){
  if(installed||restored||terminal||busy)throw refused('installation');
  try{checkClock();}catch(error){terminal=true;throw error;}
  originalFetch=globalThis.fetch;
  globalThis.fetch=fetch;installed=true;
  // The SDK must use the budgeted fetch. Direct Node HTTP transports cannot bypass reservations.
  const deny=()=>{terminal=true;throw refused('unbudgeted_transport');};
  for(const name of ['node:http','node:https']){const transport=require(name);for(const method of ['request','get']){const original=transport[method];transport[method]=deny;restores.push(()=>{transport[method]=original;});}}
  return restore;
 }
 function restore(){
  if(restored)return;restored=true;terminal=true;controller?.abort();
  if(installed){for(const undo of restores.reverse())undo();if(globalThis.fetch===fetch)globalThis.fetch=originalFetch;installed=false;}
 }
 return Object.freeze({fetch,install,restore,inspect});
}
module.exports={ENDPOINT,EXPIRES_BEFORE,LIMITS,plan,prepare,createTransport};
if(require.main===module){if(process.argv.length===2||process.argv[2]==='plan')console.log(JSON.stringify(plan()));else{console.error('Use plan; provider calls require an explicit pilot runner.');process.exitCode=1;}}
