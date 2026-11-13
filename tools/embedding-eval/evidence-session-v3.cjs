"use strict";
const fs=require('node:fs'),path=require('node:path');
const {hash}=require('./core.cjs');
const {executionManifest,writeNew}=require('./evidence-run.cjs');
const {PROFILE,RESERVATION,inspectUsage}=require('./evidence-transport-v3.cjs');
const {AUTHORIZATION_ID,CAP_MICROS_EUR,openBudget,microsEurReservation}=require('../test-budget/guard.cjs');
const ROOT=path.resolve(__dirname,'../..');
const POLICY=Object.freeze({authorizationId:AUTHORIZATION_ID,capMicrosEUR:CAP_MICROS_EUR,
 scope:'current-local-test-campaign-only',currency:'EUR',reservationUSDToEUR:{numerator:5,denominator:4,rounding:'ceiling'},
 referenceFx:{date:'2026-11-12',usdPerEUR:'1.1081',source:'https://www.ecb.europa.eu/stats/shared/pdf/eurofxref.pdf'},
 priceSource:'https://ai.google.dev/gemini-api/docs/pricing',priceVerifiedAt:'2026-11-13',
 fullReservationRetained:true,automaticRefund:false,productionBudget:false});
function manifest(){const value=executionManifest();for(const file of ['tools/embedding-eval/evidence-diagnostic.cjs','tools/test-budget/guard.cjs','tools/embedding-eval/evidence-session-v2.cjs','tools/embedding-eval/evidence-diagnostic-v2.cjs','tools/embedding-eval/evidence-calibration-v2.cjs','tools/embedding-eval/evidence-transport-v3.cjs','tools/embedding-eval/evidence-session-v3.cjs','tools/embedding-eval/evidence-diagnostic-v3.cjs','tools/embedding-eval/evidence-calibration-v3.cjs'])value.files.push([file,hash(fs.readFileSync(path.join(ROOT,file),'utf8'))]);return value;}
function approval(args,planHash,budgetUSD){if(args.length!==7||args[0]!=='apply'||args[1]!=='--approved-plan'||args[2]!==planHash||args[3]!=='--budget-usd'||args[4]!==budgetUSD||args[5]!=='--total-budget-eur'||args[6]!=='4.00')throw Error('Exact current plan, per-run USD bound and cumulative EUR approval required');}
function outputDirectory(kind,planHash){if(!['diagnostic','calibration'].includes(kind)||!/^[a-f0-9]{64}$/.test(planHash))throw Error('Invalid output identity');return path.join(ROOT,'tmp/phase3/evidence-v3-eur4',kind+'-'+planHash);}
function boundedRead(file,max=4194304){const stat=fs.lstatSync(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>max)throw Error('Invalid local evidence');return JSON.parse(fs.readFileSync(file,'utf8'));}
function newRun(directory,ledger,plan){fs.mkdirSync(directory,{recursive:true});if(fs.lstatSync(directory).isSymbolicLink())throw Error('Invalid output');const lock=path.join(directory,'run.lock');const fd=fs.openSync(lock,'wx',0o600);let ready=false;try{writeNew(path.join(directory,'ledger.json'),ledger);writeNew(path.join(directory,'plan.json'),plan);ready=true;}finally{if(!ready){fs.closeSync(fd);fs.unlinkSync(lock);}}return{save:async value=>{const next=path.join(directory,'ledger.next.json');writeNew(next,value);fs.renameSync(next,path.join(directory,'ledger.json'));},result:value=>writeNew(path.join(directory,'result.json'),value),close:()=>{fs.closeSync(fd);fs.unlinkSync(lock);}};}
async function usageSnapshot(response){const reader=response.clone().body?.getReader();if(!reader)return{inspection:'no_body'};let size=0;const chunks=[];try{for(;;){const{done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536){void reader.cancel().catch(()=>{});return{inspection:'byte_limit'};}chunks.push(Buffer.from(value));}let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return{inspection:'invalid_json'};}const inspected=inspectUsage(body?.usageMetadata);return{inspection:'scalar_usage_only',usageObserved:inspected.snapshot,usageViolation:inspected.violation,usageWarnings:inspected.warnings};}finally{reader.releaseLock();}}
function protectedFetch({plan,ledger,budget,fetchImpl,onUsage,onDispatchRefused}){
 if(typeof fetchImpl!=='function'||typeof budget?.dispatch!=='function')throw Error('Cumulative budget guard required');
 return async(url,init)=>{
  const index=ledger.attempts.length-1,attempt=ledger.attempts[index];let body;try{body=JSON.parse(init?.body);}catch{throw Error('Budgeted request mismatch');}
  if(url!=='https://generativelanguage.googleapis.com/v1beta/models/'+PROFILE.model+':generateContent'||init.method!=='POST'||init.redirect!=='error'||attempt?.status!=='reserved'||attempt.reservation!==RESERVATION||attempt.requestHash!==hash(body)||init.signal?.aborted)throw Error('Budgeted request mismatch');
  let entered=false,response;
  try{response=await budget.dispatch({attemptId:plan.planHash+':'+index,planHash:plan.planHash,requestHash:attempt.requestHash,reservationMicrosEUR:microsEurReservation(attempt.reservation)},async()=>{entered=true;if(init.signal?.aborted)throw Error('Aborted before dispatch');return fetchImpl(url,init);});}
  catch(error){if(!entered&&onDispatchRefused)onDispatchRefused();throw error;}
  if(onUsage)try{onUsage(await usageSnapshot(response));}catch{onUsage({inspection:'safe_inspection_failed'});}
  return response;
 };
}
module.exports={ROOT,POLICY,manifest,approval,outputDirectory,boundedRead,newRun,usageSnapshot,protectedFetch,openBudget,microsEurReservation};
