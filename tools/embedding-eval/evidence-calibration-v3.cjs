"use strict";
const path=require('node:path');
const {hash}=require('./core.cjs');
const {PROFILE,MAX_ATTEMPTS,MAX_BUDGET,RESERVATION,freshLedger,createBudgetedTransport}=require('./evidence-transport-v3.cjs');
const {makeEvidencePlan,scoreEvidenceResults}=require('./evidence-protocol.cjs');
const diagnostic=require('./evidence-diagnostic-v3.cjs');
const session=require('./evidence-session-v3.cjs');
function backend(){require('../../backend/node_modules/ts-node').register({project:path.resolve(__dirname,'../../backend/tsconfig.json')});return{...require('../../backend/src/infrastructure/external/gemini-evidence.adapter.ts'),...require('../../backend/src/application/use-cases/answer-from-evidence.usecase.ts'),...require('../../backend/src/infrastructure/security/sha256-evidence-fingerprinter.ts')};}
function requireDiagnostic(result,plan){if(!result||result.version!=='evidence-diagnostic-v3-execution'||result.planHash!==plan.planHash||result.executionHash!==plan.executionHash||result.authorizationId!==session.POLICY.authorizationId||result.status!=='diagnostic_proposal_accepted'||result.generationDispatches!==1||result.proposalAccepted!==true||result.httpStatus!==200||result.usageViolation!==null||result.preValidationUsage?.inspection!=='scalar_usage_only'||result.preValidationUsage.usageViolation!==null||result.validationEvaluated!==false)throw Error('Accepted current diagnostic required before calibration');}
async function prepare(dependencies={}){
 const dataset=dependencies.dataset||require('./fixtures/news-es-validation-v2.json'),review=dependencies.review||require('./fixtures/news-es-validation-v2.review.json');
 const saved=dependencies.sourceLedger||session.boundedRead(path.resolve(__dirname,'../../tmp/phase3/embedding-validation-d3-validation-v2.json'));
 const runtime=dependencies.backend||backend();const diagnosticPrepared=await diagnostic.prepare(dependencies);
 const execution=(dependencies.manifest||session.manifest)();
 const protocolPlan=makeEvidencePlan(dataset,review,saved,PROFILE,runtime.EVIDENCE_PROMPTS,execution);
 const body={version:'evidence-calibration/v3-eur4',protocolPlanHash:protocolPlan.planHash,cumulativeBudget:session.POLICY,
 diagnosticPlanHash:diagnosticPrepared.plan.planHash,executionHash:hash(execution),maxAttempts:MAX_ATTEMPTS,maxBudgetMicrosUSD:MAX_BUDGET,
 casesHash:hash(protocolPlan.cases),maxReservationMicrosEUR:session.microsEurReservation(RESERVATION)*MAX_ATTEMPTS,validationEvaluated:false};
 const plan={...body,planHash:hash(body)};return{plan,protocolPlan,diagnosticPlan:diagnosticPrepared.plan,dataset,runtime};
}
function publicPlan(prepared){const{plan,protocolPlan}=prepared;return{...plan,caseCount:protocolPlan.cases.length,calibrationOnly:true,requiresAcceptedDiagnostic:true,requiresCurrentPlanApproval:true,previousBudgetsReusable:false,networkExecuted:false,qualityEvaluated:false,applicationIndexChanged:false};}
async function perform(prepared,dependencies){
 const{plan,protocolPlan,dataset,runtime}=prepared;requireDiagnostic(dependencies.diagnosticResult,prepared.diagnosticPlan);
 const budget=dependencies.budget||session.openBudget();budget.inspect();
 const ledger=dependencies.ledger||freshLedger(protocolPlan.planHash);
 const fetchImpl=session.protectedFetch({plan,ledger,budget,fetchImpl:dependencies.fetchImpl});
 for(const c of protocolPlan.cases){
  const transport=createBudgetedTransport({caseId:c.caseId,caseHash:c.caseHash,ledger,save:dependencies.save,fetchImpl,apiKey:dependencies.apiKey,prompts:runtime.EVIDENCE_PROMPTS,...(dependencies.wait?{wait:dependencies.wait}:{})});
  const adapter=new runtime.GeminiEvidenceAdapter(transport);const service=new runtime.AnswerFromEvidenceUseCase(adapter,adapter,new runtime.Sha256EvidenceFingerprinter(),10000);
  const output=await service.execute(c.input);ledger.results.push({caseId:c.caseId,caseHash:c.caseHash,planHash:protocolPlan.planHash,output});await dependencies.save(ledger);
  if(output.decision==='unavailable'||ledger.attempts.some(a=>a.status!=='completed'))throw Error('Incomplete calibration requires review');
 }
 const score=scoreEvidenceResults(protocolPlan,dataset,ledger.results);
 return{...score,version:'evidence-calibration-v3-execution',sessionPlanHash:plan.planHash,protocolPlanHash:protocolPlan.planHash,authorizationId:session.POLICY.authorizationId,attempts:ledger.attempts.length,reservedMicrosUSD:ledger.attempts.reduce((n,a)=>n+a.reservation,0),cumulativeBudget:budget.inspect(),usageWarnings:ledger.attempts.flatMap((a,index)=>(a.usageWarnings||[]).map(code=>({attempt:index,code}))),actualBilledCostUSD:null};
}
async function main(args,env=process.env,dependencies={}){
 if(!(args.length===0||(args.length===1&&args[0]==='plan')||args[0]==='apply'))throw Error('Use plan or approved apply');
 const prepared=await prepare(dependencies);if(!args.length||args[0]==='plan'){console.log(JSON.stringify(publicPlan(prepared),null,2));return;}
 session.approval(args,prepared.plan.planHash,'0.20');if(!env.GEMINI_API_KEY)throw Error('Provider configuration missing');
 const prior=session.boundedRead(path.join(session.outputDirectory('diagnostic',prepared.diagnosticPlan.planHash),'result.json'));
 requireDiagnostic(prior,prepared.diagnosticPlan);const budget=dependencies.budget||session.openBudget();budget.inspect();
 const ledger=freshLedger(prepared.protocolPlan.planHash),files=session.newRun(session.outputDirectory('calibration',prepared.plan.planHash),ledger,publicPlan(prepared));
 try{const result=await perform(prepared,{diagnosticResult:prior,ledger,budget,save:files.save,fetchImpl:dependencies.fetchImpl||globalThis.fetch,apiKey:env.GEMINI_API_KEY});files.result(result);console.log(JSON.stringify(result,null,2));}finally{files.close();}
}
module.exports={prepare,publicPlan,requireDiagnostic,perform,main};
if(require.main===module)main(process.argv.slice(2)).catch(()=>{console.error('Current calibration stopped. No automatic retry, holdout scoring, old approval or cumulative budget reset.');process.exitCode=1;});
