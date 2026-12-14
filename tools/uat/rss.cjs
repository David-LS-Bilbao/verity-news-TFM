// Opt-in RSS worker for the owned local UAT; backend network policy remains closed.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const ci=require('../ci/integration.cjs');
const ROOT=path.resolve(__dirname,'../..'),DIR=path.join(ROOT,'tmp/uat');
const INTERVAL=30*60*1000;
const CATEGORIES=new Set(['general','economia','deportes','tecnologia','ciencia','politica','internacional','cultura','salud','espana','entretenimiento','ciencia-tecnologia']);
function session(expected,{ready=true,read=fs.readFileSync,alive=pid=>process.kill(pid,0)}={}){
 const state=JSON.parse(read(path.join(DIR,'status.json'),'utf8'));
 if(!/^[a-f0-9-]{36}$/.test(expected||'')||state.session!==expected||state.project!=='verity-v2-uat'||
    read(path.join(DIR,'owned'),'utf8')!==expected||!Number.isSafeInteger(state.pid)||state.pid<=0)throw Error('Owned UAT session required');
 alive(state.pid);
 if(ready&&state.ready!==true)throw Object.assign(Error('UAT not ready'),{code:'UAT_NOT_READY'});
 return state;
}
function workerEnvironment(inherited,expected){
 if(inherited.VERITY_UAT_LIVE_RSS!=='true'||inherited.VERITY_UAT_OFFLINE_AI!=='true'||inherited.VERITY_AI_ENABLED!=='false'||inherited.VERITY_BACKGROUND_JOBS_ENABLED!=='false')throw Error('Explicit offline-AI RSS UAT required');
 const env={...ci.integrationEnvironment('verity',inherited),VERITY_AI_ENABLED:'false',VERITY_BACKGROUND_JOBS_ENABLED:'false',VERITY_UAT_LIVE_RSS:'true',VERITY_UAT_OFFLINE_AI:'true',VERITY_UAT_SESSION:expected,VERITY_SEMANTIC_MODE:'off'};
 // A separate sanitized process receives no Firebase, admin, model, Jina or proxy credentials.
 return env;
}
function createService(inherited=process.env,deps={}){
 const persistent=inherited.VERITY_LOCAL_PERSISTENT==='true',expected=inherited.VERITY_UAT_SESSION,env=persistent?require('../local/runtime.cjs').workerEnvironment(inherited,expected):workerEnvironment(inherited,expected);
 const validate=deps.session||(persistent?(id=>require('../local/settings.cjs').session(id,{env:inherited})):session),execute=deps.execute||ci.execute;
 const schedule=deps.schedule||setTimeout,cancel=deps.cancel||clearTimeout;
 const controller=new AbortController();let pending=null,pendingKey=null,timer,closed=false;
 function run(operation,category){
  if(closed)return Promise.reject(Error('RSS worker closed'));
  if(operation==='feed'&&!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(category||''))return Promise.reject(Error('RSS operation refused'));
  if(!['all','category','feed'].includes(operation)||(operation==='category'&&!CATEGORIES.has(category)))return Promise.reject(Error('RSS operation refused'));
  const key=operation+':'+(category||'');
  if(pending){
   if(pendingKey===key)return pending;
   if(operation==='feed')return Promise.reject(Object.assign(Error('RSS worker busy'),{code:'RSS_BUSY'}));
   if(pendingKey==='all:'&&operation==='category')return pending.then(result=>{const outcome=result.results?.[category];if(!outcome)throw Error('Missing category result');return outcome;});
   return pending.catch(()=>undefined).then(()=>run(operation,category));
  }
  validate(expected);pendingKey=key;
  pending=(async()=>{
   const output=await execute(process.execPath,['-r','ts-node/register',path.join(ROOT,'backend/scripts/uat-live-rss.ts'),expected,operation,...(category?[category]:[])],{cwd:path.join(ROOT,'backend'),env,capture:true,timeout:240000,signal:controller.signal});
   const line=output.split(/\r?\n/).reverse().find(x=>x.startsWith('UAT_RSS_RESULT '));
   if(!line)throw Error('RSS worker result missing');
   const result=JSON.parse(line.slice(15));
   if(result.version!=='verity-uat-live-rss/v1'||result.paidAiCalls!==0||result.operation!==operation||!result.data)throw Error('RSS worker result refused');
   validate(expected);
   if(operation==='feed'){
    const {id,status,actorUid}=result.data;
    if(id!==category||!['COMPLETED','FAILED','PARTIAL','PENDING'].includes(status)||typeof actorUid!=='string'||!actorUid||actorUid.length>128)throw Error('RSS operation result refused');
    return {id,status,actorUid};
   }
   const outputDir=persistent?require('../local/settings.cjs').paths(inherited).root:DIR;fs.mkdirSync(outputDir,{recursive:true});(deps.write||fs.writeFileSync)(path.join(outputDir,'live-rss-last.json'),JSON.stringify(result,null,2)+'\n');
   return result.data;
  })().finally(()=>{pending=null;pendingKey=null;});
  return pending;
 }
 async function tick(){
  let delay=INTERVAL;
  try{await run('all');}catch(error){if(['UAT_NOT_READY','LOCAL_NOT_READY'].includes(error.code))delay=5000;else console.error(JSON.stringify({event:'uat-rss-sync-failed',privateValuesLogged:false}));}
  if(!closed)timer=schedule(tick,delay);
 }
 return{
  ingestAll:()=>run('all'),
  syncFeed:operationId=>run('feed',operationId),
  execute:request=>run('category',request.category||'general'),
  start(){if(!closed&&timer===undefined)timer=schedule(tick,5000);},
  async close(){closed=true;if(timer!==undefined)cancel(timer);controller.abort();await pending?.catch(()=>undefined);},
 };
}
module.exports={session,workerEnvironment,createService,INTERVAL};
