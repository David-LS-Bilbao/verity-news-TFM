'use strict';
const fs=require('node:fs');const path=require('node:path');
const {hash}=require('./core.cjs');const engine=require('./ledger-engine.cjs');
const {PROTOCOL,makePlan,makeSpec,freezeCalibration,evaluateHeldout}=require('./validation-protocol.cjs');
function writeFreezeOnce(file,freeze){
 if(fs.existsSync(file)){
  if(fs.statSync(file).size>1024*1024)throw Error('Invalid freeze file');
  const previous=JSON.parse(fs.readFileSync(file,'utf8'));if(hash(previous)!==hash(freeze))throw Error('Frozen selection cannot be replaced');return previous;
 }
 const fd=fs.openSync(file,'wx',0o600);try{fs.writeFileSync(fd,JSON.stringify(freeze,null,2)+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}return freeze;
}
function finalize({dataset,review,ledger,persistFreeze}){
 const calibration=freezeCalibration(dataset,review,ledger);
 if(!calibration.freeze)return {status:'calibration_blocked',calibration:calibration.calibration,validationEvaluated:false,releaseApproved:false,newProviderRequests:0,sourceExecutionMode:ledger.executionMode};
 if(typeof persistFreeze!=='function')throw Error('Durable selection freeze required');
 const frozen=persistFreeze(calibration.freeze);
 const validation=evaluateHeldout(dataset,review,ledger,frozen);
 return {...validation,calibration:calibration.calibration};
}
async function main(args,env=process.env){
 const dataset=require('./fixtures/news-es-validation-v2.json');const review=require('./fixtures/news-es-validation-v2.review.json');
 const plan=makePlan(dataset,review);const spec=makeSpec(dataset,review);
 if(args.length===0||(args.length===1&&args[0]==='plan')){console.log(JSON.stringify({...plan,approvalFingerprint:hash(plan)},null,2));return;}
 const output=path.resolve(__dirname,'../../tmp/phase3');
 const file=path.join(output,'embedding-validation-d3-validation-v2.json');const freezeFile=path.join(output,'d3-validation-v2.freeze.json');
 if(args.length===1&&args[0]==='report'){
  if(!fs.existsSync(file)||fs.statSync(file).size>4*1024*1024)throw Error('Complete validation ledger required');
  const ledger=JSON.parse(fs.readFileSync(file,'utf8'));
  console.log(JSON.stringify(finalize({dataset,review,ledger,persistFreeze:freeze=>writeFreezeOnce(freezeFile,freeze)}),null,2));return;
 }
 if(args[0]!=='apply'||args.length!==5)throw Error('Use plan, report, or apply --approved-plan HASH --budget-usd 0.20');
 const flags=new Map();for(let i=1;i<args.length;i+=2){if(flags.has(args[i]))throw Error('Duplicate flag');flags.set(args[i],args[i+1]);}
 if(flags.size!==2||flags.get('--approved-plan')!==hash(plan)||flags.get('--budget-usd')!=='0.20')throw Error('New frozen plan and budget approval required');
 const fresh=engine.createLedger(spec,200000,'live');if(!env.GEMINI_API_KEY)throw Error('Provider configuration required');
 fs.mkdirSync(output,{recursive:true});if(fs.lstatSync(output).isSymbolicLink())throw Error('Invalid output directory');
 const lock=file+'.lock',descriptor=fs.openSync(lock,'wx');
 try{
  if(fs.existsSync(file)&&fs.statSync(file).size>4*1024*1024)throw Error('Invalid ledger');
  const ledger=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):fresh;if(ledger.executionMode!=='live')throw Error('Live ledger required');
  const save=async value=>{const temporary=file+'.tmp',fd=fs.openSync(temporary,'wx',0o600);try{fs.writeFileSync(fd,JSON.stringify(value));fs.fsyncSync(fd);}finally{fs.closeSync(fd);}fs.renameSync(temporary,file);};
  await engine.executeEvaluation({spec,ledger,budgetMicrosUSD:200000,save,fetchImpl:globalThis.fetch,apiKey:env.GEMINI_API_KEY,
   onProgress:progress=>{if(progress.completed%8===0||progress.completed===progress.total)process.stderr.write(`Validation progress: ${progress.completed}/${progress.total}\n`);}});
  const result=finalize({dataset,review,ledger,persistFreeze:freeze=>writeFreezeOnce(freezeFile,freeze)});
  console.log(JSON.stringify({...result,attempts:ledger.attempts.length,reservedCostUSD:ledger.attempts.reduce((sum,a)=>sum+a.reservation,0)/1e6,actualBilledCostUSD:null},null,2));
 }finally{fs.closeSync(descriptor);fs.unlinkSync(lock);}
}
module.exports={writeFreezeOnce,finalize,main};
if(require.main===module)main(process.argv.slice(2)).catch(()=>{console.error('Independent validation stopped. Check approved plan, ledger and configuration. No implicit retry or reselection; credentials are never printed.');process.exitCode=1;});
