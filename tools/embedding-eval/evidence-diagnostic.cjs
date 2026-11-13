"use strict";
const fs=require('node:fs'),path=require('node:path');
const {hash,CANDIDATES}=require('./core.cjs');
const {buildCalibrationContext}=require('./evidence-calibration-context.cjs');
const {executionManifest,writeNew}=require('./evidence-run.cjs');
const {requestBody,PROFILE,RESERVATION,freshLedger,createBudgetedTransport}=require('./evidence-transport.cjs');
const LIMITS=Object.freeze({maxAttempts:1,budgetMicrosUSD:2000});
const PARENT='01254e16f9bec38361ebbd71bc8a6db3f28e94a6bd9e69bd03c3d480b60c2fb8';
const NETWORK_CODES=new Set(['ENOTFOUND','EAI_AGAIN','ECONNREFUSED','ECONNRESET','ETIMEDOUT','UND_ERR_CONNECT_TIMEOUT','CERT_HAS_EXPIRED','SELF_SIGNED_CERT_IN_CHAIN','UNABLE_TO_VERIFY_LEAF_SIGNATURE','DEPTH_ZERO_SELF_SIGNED_CERT']);
function safeShape(body){
 const candidate=Array.isArray(body?.candidates)?body.candidates[0]:undefined;
 const parts=Array.isArray(candidate?.content?.parts)?candidate.content.parts:[];
 const allowed=['text','thought','thoughtSignature','inlineData','functionCall','executableCode','codeExecutionResult','fileData'];
 const finishes=['STOP','MAX_TOKENS','SAFETY','RECITATION','OTHER','BLOCKLIST','PROHIBITED_CONTENT','SPII','MALFORMED_FUNCTION_CALL'];
 const statuses=['INVALID_ARGUMENT','UNAUTHENTICATED','PERMISSION_DENIED','NOT_FOUND','RESOURCE_EXHAUSTED','INTERNAL','UNAVAILABLE','DEADLINE_EXCEEDED'];
 return {candidateCount:Array.isArray(body?.candidates)?body.candidates.length:null,finishReason:finishes.includes(candidate?.finishReason)?candidate.finishReason:'not_classified',partCount:parts.length,
  partShapes:parts.slice(0,8).map(part=>({knownKeys:part&&typeof part==='object'?allowed.filter(key=>Object.hasOwn(part,key)):[],unknownKeyCount:part&&typeof part==='object'?Object.keys(part).filter(key=>!allowed.includes(key)).length:0})),
  apiErrorStatus:statuses.includes(body?.error?.status)?body.error.status:null,hasUsageMetadata:!!body?.usageMetadata};
}
async function inspectResponse(response){
 const clone=response.clone();const reader=clone.body?.getReader();if(!reader)return {inspection:'no_body'};
 const chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536){void reader.cancel().catch(()=>{});return {inspection:'byte_limit'};}chunks.push(Buffer.from(value));}
  let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return {inspection:'invalid_json'};}
  return {inspection:'json_shape_only',...safeShape(body)};
 }finally{reader.releaseLock();}
}
function approval(args,planHash){if(args.length!==5||args[0]!=='apply'||args[1]!=='--approved-plan'||args[2]!==planHash||args[3]!=='--budget-usd'||args[4]!=='0.002')throw Error('Exact diagnostic approval required');}
async function perform({plan,payload,Adapter,ledger,save,fetchImpl,apiKey,wait}){
 if(plan.maxAttempts!==1||plan.maxBudgetMicrosUSD!==2000||plan.requestHash!==hash(requestBody('proposal',payload,plan.prompts)))throw Error('Diagnostic request mismatch');
 const evidence={generationDispatches:0,proposalAccepted:false,httpStatus:null,networkCode:null,responseShape:null};
 const signal=AbortSignal.timeout(10000);
 const transport=createBudgetedTransport({caseId:'first-proposal',caseHash:plan.caseHash,ledger,limits:LIMITS,save,apiKey,prompts:plan.prompts,...(wait?{wait}:{}),fetchImpl:async(url,init)=>{
  if(evidence.generationDispatches!==0)throw Error('Single dispatch only');evidence.generationDispatches++;
  let response;try{response=await fetchImpl(url,init);}catch(error){const code=error?.cause?.code??error?.code;evidence.networkCode=NETWORK_CODES.has(code)?code:'not_classified';throw Error('Diagnostic network error');}
  evidence.httpStatus=response.status;try{evidence.responseShape=await inspectResponse(response);}catch{evidence.responseShape={inspection:signal.aborted?'aborted':'read_error'};}return response;
 }});
 const adapter=new Adapter({generate(stage,value,currentSignal){if(stage!=='proposal'||hash(requestBody(stage,value,plan.prompts))!==plan.requestHash)throw Error('Diagnostic request changed');return transport.generate(stage,value,currentSignal);}});
 try{await adapter.propose(plan.request,signal);evidence.proposalAccepted=true;}
 catch{evidence.failureCategory=ledger.attempts.at(-1)?.failureCode??'proposal_contract_or_pre_dispatch_error';}
 return {...evidence,usageViolation:ledger.attempts.at(-1)?.usageViolation??null,usageObserved:ledger.attempts.at(-1)?.usageObserved??null,status:evidence.proposalAccepted?'diagnostic_proposal_accepted':'diagnostic_stopped',reservedMicrosUSD:ledger.attempts.reduce((sum,a)=>sum+a.reservation,0),actualBilledCostUSD:null,qualityEvaluated:false,validationEvaluated:false};
}
async function prepare(){
 require('../../backend/node_modules/ts-node').register({project:path.resolve(__dirname,'../../backend/tsconfig.json')});
 const backend=require('../../backend/src/infrastructure/external/gemini-evidence.adapter.ts');
 const dataset=require('./fixtures/news-es-validation-v2.json'),review=require('./fixtures/news-es-validation-v2.review.json');
 const file=path.resolve(__dirname,'../../tmp/phase3/embedding-validation-d3-validation-v2.json');
 if(fs.lstatSync(file).isSymbolicLink()||fs.statSync(file).size>4*1024*1024)throw Error('Invalid saved embeddings');
 const ledger=JSON.parse(fs.readFileSync(file,'utf8'));
 const q=dataset.queries.find(q=>q.split==='calibration');
 const input=buildCalibrationContext(dataset,review,ledger,CANDIDATES[0].id,q.id).input;
 const request={version:'evidence-answer/v1',question:input.question,sources:input.sources.map((s,i)=>({...s,id:`s${i+1}`}))};
 let payload;const capture=new backend.GeminiEvidenceAdapter({generate:async(stage,value)=>{if(stage!=='proposal')throw Error('Proposal only');payload=value;return {decision:'abstain',reason:'insufficient_evidence'};}});await capture.propose(request);
 const manifest=executionManifest();manifest.files.push(['tools/embedding-eval/evidence-diagnostic.cjs',hash(fs.readFileSync(__filename,'utf8'))]);
 const body={version:'evidence-diagnostic/v1',parentPlanHash:PARENT,model:PROFILE.model,profile:PROFILE,maxAttempts:1,maxBudgetMicrosUSD:2000,reservationMicrosUSD:RESERVATION,caseHash:hash(input),requestHash:hash(requestBody('proposal',payload,backend.EVIDENCE_PROMPTS)),prompts:backend.EVIDENCE_PROMPTS,request,executionHash:hash(manifest)};
 const plan={...body,planHash:hash(body)};
 return {plan,payload,Adapter:backend.GeminiEvidenceAdapter};
}
function publicPlan(plan){const {request,prompts,...rest}=plan;return {...rest,promptHash:hash(prompts),requiresNewExplicitBudget:true,networkExecuted:false,qualityEvaluated:false,validationEvaluated:false};}
async function main(args,env=process.env){
 if(!(args.length===0||(args.length===1&&args[0]==='plan')||args[0]==='apply'))throw Error('Unknown diagnostic action');
 const prepared=await prepare(),{plan}=prepared;
 if(args.length===0||args[0]==='plan'){console.log(JSON.stringify(publicPlan(plan),null,2));return;}
 approval(args,plan.planHash);if(!env.GEMINI_API_KEY)throw Error('Provider configuration unavailable');
 const root=path.resolve(__dirname,'../../tmp/phase3/evidence-diagnostic-v1');fs.mkdirSync(root,{recursive:true});if(fs.lstatSync(root).isSymbolicLink())throw Error('Invalid output');
 const lock=path.join(root,'run.lock'),fd=fs.openSync(lock,'wx',0o600);
 try{const ledger=freshLedger(plan.planHash,LIMITS),file=path.join(root,'ledger.json');writeNew(file,ledger);writeNew(path.join(root,'plan.json'),publicPlan(plan));
  const save=async value=>{const tmp=path.join(root,'ledger.next.json');writeNew(tmp,value);fs.renameSync(tmp,file);};
  const result=await perform({...prepared,ledger,save,fetchImpl:globalThis.fetch,apiKey:env.GEMINI_API_KEY});
  writeNew(path.join(root,'result.json'),{...result,planHash:plan.planHash});console.log(JSON.stringify(result,null,2));
 }finally{fs.closeSync(fd);fs.unlinkSync(lock);}
}
module.exports={LIMITS,safeShape,inspectResponse,approval,perform,publicPlan,prepare,main};
if(require.main===module)main(process.argv.slice(2)).catch(()=>{console.error('Diagnostic stopped. No implicit retry or use of previous budgets; inspect local safe evidence.');process.exitCode=1;});
