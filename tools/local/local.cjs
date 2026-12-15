// Explicit persistent local app. No production/VPS targets or paid AI capabilities.
'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const settings=require('./settings.cjs'),privacy=require('./private.cjs'),runtime=require('./runtime.cjs'),backup=require('./backup.cjs');
const ci=require('../ci/integration.cjs'),ecosystem=require('../ci/ecosystem.cjs'),checks=require('../ci/checks.cjs');
const ROOT=path.resolve(__dirname,'../..'),APP='http://127.0.0.1:3164',CONTROL='http://127.0.0.1:3166';
const readJson=file=>JSON.parse(fs.readFileSync(file,'utf8'));
function plan(){return{profile:settings.PROFILE,defaultConnects:false,commands:['start','stop','status','backup','retention-preview','space-check'],app:APP,access:CONTROL,databases:'dedicated persistent named volumes',quota:'40 GiB combined monitoring budget; no Docker hard quota',retention:'preview only',paidAi:false};}
function safeWrite(file,value){const temporary=file+'.tmp-'+process.pid;fs.writeFileSync(temporary,JSON.stringify(value,null,2)+'\n',{mode:0o600});fs.renameSync(temporary,file);}
function maintenanceEnvironment(inherited=process.env){return{...backup.safeEnvironment(inherited),VERITY_LOCAL_PERSISTENT:'true',VERITY_LOCAL_BACKUP_DIR:settings.paths(inherited).backups};}
async function start(inherited=process.env){
 const location=settings.paths(inherited),privateConfig=privacy.read(location.privateFile),maintenanceEnv=maintenanceEnvironment(inherited);
 if(privateConfig.profile!==settings.PROFILE||privateConfig.migrationComplete!==true||privateConfig.identities?.length!==3)throw Error('Verified persistent migration required');
 if(fs.existsSync(location.session)){
  const old=readJson(location.session);if(old.profile!==settings.PROFILE)throw Error('Unowned local session file');
  if(await require('./process-owner.cjs').isManager(old.pid))throw Error('Local app already running');
  fs.renameSync(location.session,location.session+'.previous-'+Date.now());
 }
 for(const port of [3160,3162,3164,3166])await ci.assertFreePort(port);
 for(const name of ['writer.lock','maintenance.json']){const file=path.join(location.root,name);if(fs.existsSync(file)){const value=readJson(file);if(value.profile!==settings.PROFILE||!Number.isSafeInteger(value.pid))throw Error('Unowned local maintenance file');try{process.kill(value.pid,0);throw Error('Local maintenance still active');}catch(error){if(error.code==='ESRCH')fs.unlinkSync(file);else throw error;}}}
 const config=require('../firebase/validate.cjs').configuration(inherited);if(config.projectId!=='verity-news-staging-768c7')throw Error('Firebase staging required');
 const publicValues=require('../firebase/browser.cjs').publicConfiguration(config,readJson(path.join(ROOT,'tmp/firebase-browser/web-config.json')));
 const session=crypto.randomUUID(),env=runtime.environments(inherited,config,publicValues,crypto.randomBytes(32).toString('hex'),privateConfig,session),servers=[];
 const adminOperations=require('./admin-operations.cjs');
 adminOperations.store(location.root).init();
 const base={profile:settings.PROFILE,project:settings.PROJECT,session,pid:process.pid,origin:APP,access:CONTROL,ai:'provider disabled',identities:privateConfig.identities.map(({uid,email,displayName})=>({uid,email,displayName}))};
 let stage='databases',control,timer,stopping=false,maintenanceRunning=false,maintenancePromise;
 const status=value=>safeWrite(location.session,{...base,stage,ready:false,...value});
 fs.writeFileSync(location.owned,session,{mode:0o600});status({});
 const compose=['compose','-p',settings.PROJECT,'-f',path.join(ROOT,'tools/local/compose.persistent.yml')];
 const composeEnv={...backup.safeEnvironment(),VERITY_LOCAL_DB_PASSWORD:privateConfig.databases.verity.password,MBA_LOCAL_DB_PASSWORD:privateConfig.databases.mba.password};
 const command=(args,options={})=>require('./docker.cjs').command(args,{env:composeEnv,...options});
 async function stop(){
  if(stopping)return;stopping=true;clearInterval(timer);stage='stopping';status({});
  for(const s of servers.reverse())await s.stop().catch(()=>undefined);
  if(control)await new Promise(resolve=>control.close(resolve));
  await maintenancePromise?.catch(()=>undefined);
  await command([...compose,'stop','--timeout','30']);stage='stopped';status({dataPreserved:true});console.log(JSON.stringify({event:'persistent-local-stopped',dataPreserved:true}));
 }
 async function maintenance(){
  if(maintenanceRunning||stopping)return;maintenanceRunning=true;
  try{
   require('./admin-snapshot.cjs').writeAdminBudgetSnapshot(maintenanceEnv);
   const operations=require('./operations.cjs');const space=await operations.checkSpace(maintenanceEnv,{force:true});
   const previewFile=path.join(location.root,'retention-preview.json');if(!fs.existsSync(previewFile)||Date.now()-fs.statSync(previewFile).mtimeMs>24*3600000)await operations.retentionPreview(maintenanceEnv);
   const lastFile=path.join(location.root,'backup-last.json'),last=fs.existsSync(lastFile)?readJson(lastFile):null;
   if(!last||Date.now()-Date.parse(last.createdAt)>24*3600000){const copied=await require('./verify.cjs').takeBackup(maintenanceEnv,{kind:'daily'});safeWrite(lastFile,{...copied,createdAt:new Date().toISOString()});}
   const weeklyFile=path.join(location.root,'backup-weekly-last.json');if(!fs.existsSync(weeklyFile)||Date.now()-Date.parse(readJson(weeklyFile).createdAt)>7*24*3600000){const copied=await require('./verify.cjs').takeBackup(maintenanceEnv,{kind:'weekly'});safeWrite(weeklyFile,{...copied,createdAt:new Date().toISOString()});}
   if(stage==='ready' && !stopping)await adminOperations.runMaintenance(location.root,session,maintenanceEnv);
   if(space.canIngest===false)console.error(JSON.stringify({event:'local-storage-ingestion-blocked',detailsFile:location.status}));
  }catch{safeWrite(path.join(location.root,'maintenance-alert.json'),{profile:settings.PROFILE,at:new Date().toISOString(),alert:'local_maintenance_failed',privateValuesLogged:false});console.error(JSON.stringify({event:'local-maintenance-failed',privateValuesLogged:false}));}
  finally{maintenanceRunning=false;}
 }
 try{
  await command([...compose,'up','-d','--wait','--wait-timeout','90']);for(const t of require('./verify.cjs').targets())await backup.assertOwned(t);await require('./docker.cjs').assertPersistentData();
  stage='maintenance';status({});maintenancePromise=maintenance();await maintenancePromise;
  stage='build';status({});for(const c of checks.commands('verity-frontend','build'))await ci.execute(c.executable,c.args,{cwd:c.cwd,env:env.front,capture:true,timeout:600000});
  stage='servers';status({});for(const kind of ['verity','mba']){const child=ecosystem.startChild(process.execPath,[path.join(ROOT,'tools/uat/server.cjs'),kind],ROOT,env[kind]);servers.push(child);await ecosystem.ready(child,'http://127.0.0.1:'+(kind==='verity'?3160:3162)+'/health');}
  const next=ecosystem.startChild(process.execPath,[path.join(ROOT,'frontend/node_modules/next/dist/bin/next'),'start','-p','3164','--hostname','127.0.0.1'],path.join(ROOT,'frontend'),env.front);servers.push(next);await ecosystem.ready(next,APP+'/login');
  control=http.createServer((req,res)=>{
   if(req.headers.host!=='127.0.0.1:3166'){res.statusCode=403;res.end();return;}
   res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-"+session+"'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
   if(req.method==='GET'&&req.url==='/'){
    const space=fs.existsSync(location.status)?readJson(location.status):null,last=fs.existsSync(path.join(location.root,'backup-last.json'))?readJson(path.join(location.root,'backup-last.json')):null;
    const summary='<section class="card"><h2>Datos persistentes en local</h2><p>El cierre conserva noticias, favoritos y cuentas. IA desactivada.</p><p>Espacio: '+(space?.state||'pendiente')+'. Presupuesto conjunto: 40 GiB; aviso 70 %, retención preparada 85 %, corte de ingesta 95 %.</p><p>Última copia verificada: '+(last?.createdAt||'pendiente')+'. Retención de noticias: vista previa, sin borrado automático.</p></section>';
    let html=require('../uat/local.cjs').page(privateConfig.identities,session,{offlineAi:true,liveRss:true});html=html.replace('</h1>','</h1>'+summary).replace('Finalizar sesión de pruebas','Cerrar aplicación local').replace('Cerrando la sesión y retirando sus recursos…','Cerrando la aplicación; los datos se conservan.');res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);return;
   }
   if(req.method==='GET'&&req.url==='/storage'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(fs.existsSync(location.status)?readJson(location.status):{state:'pending'}));return;}
   if(req.method==='POST'&&req.url==='/stop'&&req.headers.origin===CONTROL&&req.headers['x-uat-session']===session){res.end('closing');setImmediate(()=>void stop());return;}
   res.statusCode=404;res.end();
  });
  await new Promise((resolve,reject)=>{control.once('error',reject);control.listen(3166,'127.0.0.1',resolve);});stage='ready';status({ready:true,storage:'persistent named volumes',createdAt:new Date().toISOString()});
  console.log(JSON.stringify({event:'persistent-local-ready',app:APP,access:CONTROL,databases:'persistent',paidAiCalls:0}));const triggerMaintenance=()=>{if(!maintenanceRunning)maintenancePromise=maintenance();};timer=setInterval(triggerMaintenance,60000);for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>void stop());
 }catch{await stop().catch(()=>undefined);console.error(JSON.stringify({event:'persistent-local-start-failed',stage,privateValuesLogged:false,servers:servers.map(s=>s.diagnostic?.())}));process.exitCode=1;}
}
async function main(args){
 const location=settings.paths(),maintenanceEnv=maintenanceEnvironment();
 if(!args.length||args[0]==='plan'){console.log(JSON.stringify(plan()));return;}
 if(args.length!==1)throw Error('Use one local command');
 if(args[0]==='start'){await start();return;}
 if(args[0]==='status'){const s=fs.existsSync(location.session)?readJson(location.session):null;let running=false;if(s?.profile===settings.PROFILE)running=s.ready===true&&await require('./process-owner.cjs').isManager(s.pid);console.log(JSON.stringify({running,ready:running,app:APP,access:CONTROL,profile:settings.PROFILE,storageFile:location.status,backupDirectory:location.backups}));return;}
 if(args[0]==='stop'){const s=readJson(location.session);settings.session(s.session);const r=await fetch(CONTROL+'/stop',{method:'POST',headers:{Origin:CONTROL,'X-UAT-Session':s.session},body:'{}'});if(!r.ok)throw Error('Local stop refused');console.log(JSON.stringify({stopRequested:true,dataWillBePreserved:true}));return;}
 if(args[0]==='backup'){console.log(JSON.stringify(await require('./verify.cjs').takeBackup(maintenanceEnv)));return;}
 if(args[0]==='retention-preview'){console.log(JSON.stringify(await require('./operations.cjs').retentionPreview(maintenanceEnv)));return;}
 if(args[0]==='space-check'){console.log(JSON.stringify(await require('./operations.cjs').checkSpace(maintenanceEnv,{force:true})));return;}
 throw Error('Unknown local command');
}
module.exports={plan,start,safeWrite,maintenanceEnvironment};if(require.main===module)main(process.argv.slice(2)).catch(()=>{console.error('Persistent local operation failed; private values omitted.');process.exitCode=1;});
