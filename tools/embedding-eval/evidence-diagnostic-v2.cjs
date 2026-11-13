"use strict";
const old=require('./evidence-diagnostic.cjs');
const {hash}=require('./core.cjs');
const {PROFILE,RESERVATION,freshLedger}=require('./evidence-transport.cjs');
const session=require('./evidence-session-v2.cjs');
async function prepare(dependencies={}){
 const prepared=await(dependencies.prepareLegacy||old.prepare)();const ancestor=prepared.plan;
 const body={version:'evidence-diagnostic/v2-eur4',previousProtocolPlanHash:ancestor.planHash,
 model:PROFILE.model,profile:PROFILE,maxAttempts:1,maxBudgetMicrosUSD:2000,
 reservationMicrosUSD:RESERVATION,reservationMicrosEUR:session.microsEurReservation(RESERVATION),
 cumulativeBudget:session.POLICY,caseHash:ancestor.caseHash,requestHash:ancestor.requestHash,
 prompts:ancestor.prompts,request:ancestor.request,executionHash:hash((dependencies.manifest||session.manifest)()),
 usageInspectionVersion:'whitelisted-scalar-counters-before-response-guards/v1'};
 return{...prepared,plan:{...body,planHash:hash(body)}};
}
function publicPlan(plan){const{request,prompts,...safe}=plan;return{...safe,promptHash:hash(prompts),requiresCurrentPlanApproval:true,previousBudgetsReusable:false,networkExecuted:false,qualityEvaluated:false,validationEvaluated:false};}
async function perform(prepared,dependencies){
 const{plan}=prepared,budget=dependencies.budget||session.openBudget();budget.inspect();
 const ledger=dependencies.ledger||freshLedger(plan.planHash,old.LIMITS);let capturedUsage={inspection:'no_response'},generationDispatches=0,dispatchGuardRefused=false;
 const fetchImpl=session.protectedFetch({plan,ledger,budget,fetchImpl:async(...args)=>{generationDispatches++;return dependencies.fetchImpl(...args);},onUsage:value=>{capturedUsage=value;},onDispatchRefused:()=>{dispatchGuardRefused=true;}});
 const result=await old.perform({...prepared,ledger,save:dependencies.save,fetchImpl,apiKey:dependencies.apiKey,...(dependencies.wait?{wait:dependencies.wait}:{})});
 return{...result,generationDispatches,dispatchGuardRefused,version:'evidence-diagnostic-v2-execution',planHash:plan.planHash,executionHash:plan.executionHash,authorizationId:session.POLICY.authorizationId,preValidationUsage:capturedUsage,cumulativeBudget:budget.inspect(),validationEvaluated:false};
}
async function main(args,env=process.env,dependencies={}){
 if(!(args.length===0||(args.length===1&&args[0]==='plan')||args[0]==='apply'))throw Error('Use plan or approved apply');
 const prepared=await prepare(dependencies),{plan}=prepared;
 if(!args.length||args[0]==='plan'){console.log(JSON.stringify(publicPlan(plan),null,2));return;}
 session.approval(args,plan.planHash,'0.002');if(!env.GEMINI_API_KEY)throw Error('Provider configuration missing');
 const budget=dependencies.budget||session.openBudget();budget.inspect();
 const ledger=freshLedger(plan.planHash,old.LIMITS),files=session.newRun(session.outputDirectory('diagnostic',plan.planHash),ledger,publicPlan(plan));
 try{const result=await perform(prepared,{ledger,budget,save:files.save,fetchImpl:dependencies.fetchImpl||globalThis.fetch,apiKey:env.GEMINI_API_KEY});files.result(result);console.log(JSON.stringify(result,null,2));}finally{files.close();}
}
module.exports={prepare,publicPlan,perform,main};
if(require.main===module)main(process.argv.slice(2)).catch(()=>{console.error('Current evidence diagnostic stopped. No automatic retry, old authorization or cumulative budget reset.');process.exitCode=1;});
