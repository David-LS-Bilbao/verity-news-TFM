"use strict";
const fs=require('node:fs'),path=require('node:path');
const protocol=require('./heldout-protocol-v1.cjs');
const {hash}=require('./core.cjs');
const session=require('./evidence-session-v3.cjs');
const {freshLedger,createBudgetedTransport}=require('./evidence-transport-v3.cjs');
const LIMITS=Object.freeze({maxAttempts:64,budgetMicrosUSD:100000});
function backend(){require('../../backend/node_modules/ts-node').register({project:path.resolve(__dirname,'../../backend/tsconfig.json')});return {
 ...require('../../backend/src/infrastructure/external/gemini-evidence.adapter.ts'),
 ...require('../../backend/src/application/use-cases/answer-from-evidence.usecase.ts'),
 ...require('../../backend/src/infrastructure/security/sha256-evidence-fingerprinter.ts')};}
function writeNew(file,value){const fd=fs.openSync(file,'wx',0o600);try{fs.writeFileSync(fd,JSON.stringify(value,null,2)+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}
function directory(root){let current=path.resolve(root);if(fs.lstatSync(current).isSymbolicLink())throw Error('Workspace symlink refused');
 for(const part of ['tmp','phase3','evidence-heldout-v1']){current=path.join(current,part);if(!fs.existsSync(current))fs.mkdirSync(current);const stat=fs.lstatSync(current);if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('Output directory refused');}return current;}
function consume(prepared){const parent=directory(prepared.root),p=prepared.plan;
 // Permanent latch is scoped to canonical D3 review, not a mutable execution hash.
 writeNew(path.join(parent,p.reviewRecordHash+'.consumed'),{version:'heldout-consumed/v1',planHash:p.planHash,executionHash:p.executionHash,reviewRecordHash:p.reviewRecordHash});
 const out=path.join(parent,p.planHash);fs.mkdirSync(out);writeNew(path.join(out,'plan.json'),p);
 return {save:async ledger=>{const next=path.join(out,'ledger.next.json');writeNew(next,ledger);fs.renameSync(next,path.join(out,'ledger.json'));},result:value=>writeNew(path.join(out,'result.json'),value)};
}
function command(args){if(args.length===0||(args.length===1&&args[0]==='plan'))return 'plan';
 if(args.length===11&&args[0]==='apply'&&args[1]==='--approved-plan'&&/^[a-f0-9]{64}$/.test(args[2])&&args[3]==='--review-hash'&&/^[a-f0-9]{64}$/.test(args[4])&&args[5]==='--execution-hash'&&/^[a-f0-9]{64}$/.test(args[6])&&args[7]==='--budget-usd'&&args[8]==='0.10'&&args[9]==='--total-budget-eur'&&args[10]==='4.00')return 'apply';
 throw Error('Use plan or exactly approved apply; retry/resume are forbidden');}
async function perform(prepared,args,dependencies={}){
 protocol.approveArgs(args,prepared);protocol.assertCurrent(prepared);
 if(typeof dependencies.apiKey!=='string'||!dependencies.apiKey||typeof dependencies.fetchImpl!=='function')throw Error('Explicit provider context required');
 if(dependencies.signal?.aborted)throw Error('Cancelled before heldout execution');
 const budget=dependencies.budget||session.openBudget(),before=budget.inspect();
 if(before.authorizationId!==prepared.plan.budget.authorizationId||before.capMicrosEUR!==4000000||before.remainingMicrosEUR<98368)throw Error('Canonical cumulative budget unavailable');
 const files=consume(prepared),ledger=freshLedger(prepared.plan.planHash,LIMITS);await files.save(ledger);
 // These are the first semantic reads of reserved material, strictly after approval and the permanent latch.
 const bundle=protocol.loadBundle(prepared,args),runtime=dependencies.runtime||backend();
 requirePrompts(runtime);
 const rows=[];let failureCode='incomplete-or-uncertain-run-no-retry';
 const save=async value=>{await files.save(value);if(dependencies.onSave)await dependencies.onSave(structuredClone(value));};
 const fetchImpl=session.protectedFetch({plan:prepared.plan,ledger,budget,fetchImpl:dependencies.fetchImpl});
 try{
  for(const c of bundle.contexts.cases){
   if(dependencies.signal?.aborted)throw Error('Cancelled');
   const transport=createBudgetedTransport({caseId:c.caseId,caseHash:c.caseHash,ledger,limits:LIMITS,save,fetchImpl,
    apiKey:dependencies.apiKey,prompts:runtime.EVIDENCE_PROMPTS,...(dependencies.wait?{wait:dependencies.wait}:{})});
   const cancellable={generate(stage,payload,signal){const combined=dependencies.signal?AbortSignal.any([signal,dependencies.signal]):signal;return transport.generate(stage,payload,combined);}};
   const adapter=new runtime.GeminiEvidenceAdapter(cancellable),service=new runtime.AnswerFromEvidenceUseCase(adapter,adapter,new runtime.Sha256EvidenceFingerprinter(),10000);
   const output=await service.execute(c.input);
   if(output.decision==='unavailable'){failureCode=['proposal_unavailable','proposal_timeout','invalid_proposal','verification_unavailable','verification_timeout','invalid_verification','fingerprint_unavailable'].includes(output.reason)?output.reason:'unclassified-unavailable';throw Error('Heldout execution stopped before scoring');}
   if(ledger.attempts.some(a=>a.status!=='completed')||dependencies.signal?.aborted)throw Error('Heldout execution stopped before scoring');
   rows.push({caseId:c.caseId,caseHash:c.caseHash,planHash:prepared.plan.planHash,output});
   // Persist only opaque output hashes, never reserved texts, labels or raw model answers.
   ledger.results.push({caseId:c.caseId,caseHash:c.caseHash,planHash:prepared.plan.planHash,decision:output.decision,outputHash:hash(output)});await save(ledger);
  }
  const score=protocol.scoreComplete(prepared,bundle,rows,ledger.attempts);
  const result={...score,attempts:ledger.attempts.length,reservedMicrosUSD:ledger.attempts.reduce((n,a)=>n+a.reservation,0),cumulativeBudget:budget.inspect(),actualBilledCostUSD:null,
   usageWarnings:ledger.attempts.flatMap((a,index)=>(a.usageWarnings||[]).map(code=>({attempt:index,code}))),
   executionMode:dependencies.simulated===true?'simulated':'live',newEmbeddingRequests:0};
  files.result(result);return result;
 }catch{
  files.result({version:'heldout-stopped/v1',planHash:prepared.plan.planHash,executionHash:prepared.plan.executionHash,reviewRecordHash:prepared.plan.reviewRecordHash,
   attempts:ledger.attempts.length,reservedMicrosUSD:ledger.attempts.reduce((n,a)=>n+a.reservation,0),validationEvaluated:false,releaseApproved:false,reason:failureCode});
  throw Error('Heldout execution stopped; permanent approval latch retained; no retry or resume');
 }
}
function requirePrompts(runtime){const p=runtime.EVIDENCE_PROMPTS;if(!p||Object.keys(p).sort().join(',')!=='proposal,verification,version'||Object.values(p).some(v=>typeof v!=='string'||!v))throw Error('Versioned real evidence prompts required');return p;}
async function main(args,env=process.env,dependencies={}){
 const mode=command(args),prepared=(dependencies.prepare||protocol.prepare)();
 if(mode==='plan'){(dependencies.print||console.log)(JSON.stringify(prepared.plan,null,2));return prepared.plan;}
 protocol.approveArgs(args,prepared);protocol.assertCurrent(prepared);
 const apiKey=env.GEMINI_API_KEY;if(typeof apiKey!=='string'||!apiKey)throw Error('Provider configuration missing');
 const cancelled=new AbortController(),stop=()=>cancelled.abort();process.once('SIGINT',stop);process.once('SIGTERM',stop);
 try{const result=await perform(prepared,args,{...dependencies,apiKey,fetchImpl:dependencies.fetchImpl||globalThis.fetch,signal:cancelled.signal});(dependencies.print||console.log)(JSON.stringify(result,null,2));return result;}
 finally{process.removeListener('SIGINT',stop);process.removeListener('SIGTERM',stop);}
}
module.exports={LIMITS,command,perform,main};
if(require.main===module)main(process.argv.slice(2)).catch(()=>{console.error('Heldout execution refused or stopped. No implicit retry, resume, reselection, budget reset or production activation.');process.exitCode=1;});
