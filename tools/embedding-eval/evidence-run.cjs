"use strict";
const fs=require('node:fs');const path=require('node:path');
const {hash}=require('./core.cjs');
const {PROFILE,RESERVATION,MAX_ATTEMPTS,MAX_BUDGET,requestBody,freshLedger,createBudgetedTransport}=require('./evidence-transport.cjs');
function loadBackend(){
 require('../../backend/node_modules/ts-node').register({project:path.resolve(__dirname,'../../backend/tsconfig.json')});
 return {...require('../../backend/src/infrastructure/external/gemini-evidence.adapter.ts'),...require('../../backend/src/application/use-cases/answer-from-evidence.usecase.ts'),...require('../../backend/src/infrastructure/security/sha256-evidence-fingerprinter.ts')};
}
function executionManifest(){
 const files=['tools/embedding-eval/evidence-run.cjs','tools/embedding-eval/evidence-transport.cjs','tools/embedding-eval/evidence-protocol.cjs','tools/embedding-eval/evidence-calibration-context.cjs','tools/embedding-eval/core.cjs','tools/embedding-eval/validation-protocol.cjs','tools/embedding-eval/ledger-engine.cjs','tools/embedding-eval/analyze-saved.cjs','backend/src/infrastructure/external/gemini-evidence.adapter.ts','backend/src/application/use-cases/answer-from-evidence.usecase.ts','backend/src/domain/services/evidence-answer.interface.ts','backend/src/infrastructure/security/sha256-evidence-fingerprinter.ts','backend/tsconfig.json'];
 return {version:'evidence-execution/v1',files:files.map(file=>[file,hash(fs.readFileSync(path.resolve(__dirname,'../..',file),'utf8'))])};
}
function checkApproval(args,planHash){
 if(args.length!==5||args[0]!=='apply'||args[1]!=='--approved-plan'||args[2]!==planHash||args[3]!=='--budget-usd'||args[4]!=='0.20')throw Error('Exact new approval required');
}
function publicPlan(plan){const {cases,...rest}=plan;return {...rest,caseCount:cases.length,requiresNewExplicitBudget:true,networkExecuted:false,validationEvaluated:false};}
function readBounded(file,max){if(fs.lstatSync(file).isSymbolicLink()||fs.statSync(file).size>max)throw Error('Invalid source file');return JSON.parse(fs.readFileSync(file,'utf8'));}
function writeNew(file,value){const fd=fs.openSync(file,'wx',0o600);try{fs.writeFileSync(fd,JSON.stringify(value,null,2)+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}
async function main(args,env=process.env){
 // Reject unknown commands before loading any provider configuration or saved vectors.
 if(!((args.length===0)||(args.length===1&&args[0]==='plan')||args[0]==='apply'))throw Error('Use plan or explicitly approved apply');
 const dataset=require('./fixtures/news-es-validation-v2.json'),review=require('./fixtures/news-es-validation-v2.review.json');
 const root=path.resolve(__dirname,'../../tmp/phase3');
 const previous=readBounded(path.join(root,'embedding-validation-d3-validation-v2.json'),4*1024*1024);
 const backend=loadBackend();
 const {makeEvidencePlan,scoreEvidenceResults}=require('./evidence-protocol.cjs');
 const plan=makeEvidencePlan(dataset,review,previous,PROFILE,backend.EVIDENCE_PROMPTS,executionManifest());
 if(args.length===0||args[0]==='plan'){console.log(JSON.stringify(publicPlan(plan),null,2));return;}
 checkApproval(args,plan.planHash);
 if(!env.GEMINI_API_KEY)throw Error('Provider key unavailable');
 if(MAX_ATTEMPTS*RESERVATION>MAX_BUDGET)throw Error('Budget exceeded');
 const ledger=freshLedger(plan.planHash),out=path.join(root,'evidence-calibration-v1');
 fs.mkdirSync(out,{recursive:true});if(fs.lstatSync(out).isSymbolicLink())throw Error('Invalid output');
 const lock=path.join(out,'run.lock');const fd=fs.openSync(lock,'wx',0o600);
 try{
  const file=path.join(out,'ledger.json');
  // No resume: even an uncertain first attempt consumes the run's permission until reviewed.
  writeNew(file,ledger);writeNew(path.join(out,'plan.json'),publicPlan(plan));
  const save=async value=>{const tmp=path.join(out,'ledger.next.json');writeNew(tmp,value);fs.renameSync(tmp,file);};
  for(const c of plan.cases){
   const transport=createBudgetedTransport({caseId:c.caseId,caseHash:c.caseHash,ledger,save,fetchImpl:globalThis.fetch,apiKey:env.GEMINI_API_KEY,prompts:backend.EVIDENCE_PROMPTS});
   const adapter=new backend.GeminiEvidenceAdapter(transport);
   const service=new backend.AnswerFromEvidenceUseCase(adapter,adapter,new backend.Sha256EvidenceFingerprinter(),10000);
   const output=await service.execute(c.input);
   ledger.results.push({caseId:c.caseId,caseHash:c.caseHash,planHash:plan.planHash,output});await save(ledger);
   if(output.decision==='unavailable'||ledger.attempts.some(a=>a.status!=='completed'))throw Error('Incomplete or uncertain run requires review');
   process.stderr.write(`Evidence calibration: ${ledger.results.length}/${plan.cases.length} cases\n`);
  }
  const score=scoreEvidenceResults(plan,dataset,ledger.results);
  writeNew(path.join(out,'result.json'),score);
  console.log(JSON.stringify({...score,attempts:ledger.attempts.length,reservedMicrosUSD:ledger.attempts.reduce((n,a)=>n+a.reservation,0),actualBilledCostUSD:null},null,2));
 }finally{fs.closeSync(fd);fs.unlinkSync(lock);}
}
module.exports={main,checkApproval,publicPlan,writeNew,requestBody,executionManifest};
if(require.main===module)main(process.argv.slice(2)).catch(()=>{console.error('Evidence evaluation stopped. No implicit retry, resume, budget extension or held-out scoring. Review the approved plan and local evidence; credentials are never printed.');process.exitCode=1;});
