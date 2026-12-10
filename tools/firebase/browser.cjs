// Explicit visual staging login; temporary identity and no private values in output.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createRequire}=require('node:module');
const {randomUUID,randomBytes}=require('node:crypto');
const {spawn}=require('node:child_process');
const {configuration}=require('./validate.cjs');
const {commands,environment}=require('../ci/checks.cjs');
const {execute,assertFreePort}=require('../ci/integration.cjs');
const ROOT=path.resolve(__dirname,'../..'),PORT=3156,ORIGIN='http://127.0.0.1:'+PORT;
const PUBLIC_FILE=path.join(ROOT,'tmp/firebase-browser/web-config.json');
const FIELDS=Object.freeze({apiKey:'NEXT_PUBLIC_FIREBASE_API_KEY',authDomain:'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',projectId:'NEXT_PUBLIC_FIREBASE_PROJECT_ID',storageBucket:'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET',messagingSenderId:'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',appId:'NEXT_PUBLIC_FIREBASE_APP_ID'});
function plan(){return{version:'verity-firebase-browser/v2',commands:['plan','run'],port:PORT,
 checks:['existing login form','wrong password rejected','valid login','reload persistence','unverified returning login shows verification prompt','visual logout'],
 creates:'one temporary email/password user in the guarded staging project',
 excludes:['backend API/database','Google popup','deployment','real user accounts','traces, screenshots and token logs']};}
function publicConfiguration(config,raw){
 if(!raw||Object.keys(FIELDS).some(key=>typeof raw[key]!=='string'||!raw[key].trim())||
 raw.projectId!==config.projectId||raw.apiKey!==config.webApiKey||raw.authDomain!==config.projectId+'.firebaseapp.com'||
 !/^\d+$/.test(raw.messagingSenderId)||!raw.appId.startsWith('1:'+raw.messagingSenderId+':web:')||
 ![config.projectId+'.appspot.com',config.projectId+'.firebasestorage.app'].includes(raw.storageBucket))throw Error('Public staging configuration refused');
 return Object.fromEntries(Object.entries(FIELDS).map(([field,variable])=>[variable,raw[field]]));
}
function browserEnvironment(publicValues,inherited){return{...environment('build',inherited),...publicValues,
 NEXT_PUBLIC_API_URL:'http://127.0.0.1:1',NEXT_PUBLIC_MBA_API_URL:'http://127.0.0.1:1',
 AI_USAGE_VERITY_API_URL:'http://127.0.0.1:1',AI_USAGE_MBA_API_URL:'http://127.0.0.1:1',MBA_API_BASE_URL:'http://127.0.0.1:1'};}
function allowedRequest(raw,projectId){
 let url;try{url=new URL(raw);}catch{return false;}
 if(url.origin===ORIGIN)return true;
 return url.protocol==='https:'&&[ 'identitytoolkit.googleapis.com','securetoken.googleapis.com','firebase.googleapis.com',projectId+'.firebaseapp.com' ].includes(url.hostname)&&(!url.port||url.port==='443');
}
function acquireLock(){const lock=path.join(os.tmpdir(),'verity-firebase-browser.lock');fs.mkdirSync(lock);return()=>fs.rmdirSync(lock);}
async function adapter(config){
 const req=createRequire(path.join(ROOT,'backend/package.json')),sdk=req('firebase-admin/app');
 const app=sdk.initializeApp({projectId:config.projectId,credential:sdk.cert({projectId:config.projectId,clientEmail:config.clientEmail,privateKey:config.privateKey})},'verity-validation-'+randomUUID());
 const auth=req('firebase-admin/auth').getAuth(app);
 return{create:properties=>auth.createUser(properties),get:uid=>auth.getUser(uid),delete:uid=>auth.deleteUser(uid),close:()=>sdk.deleteApp(app)};
}
function startNext(env){
 const child=spawn(process.execPath,[path.join(ROOT,'frontend/.next/standalone/server.js')],
 {cwd:path.join(ROOT,'frontend'),env:{...env,PORT:String(PORT),HOSTNAME:'127.0.0.1'},shell:false,stdio:'ignore'});
 let closed=false,failed=false;
 const completion=new Promise((resolve,reject)=>{child.once('error',()=>{failed=true;});child.once('close',(code,signal)=>{closed=true;if(failed||code!==0||signal)reject(Error('Next process did not stop normally'));else resolve();});});completion.catch(()=>{});
 return{exited:()=>closed,async stop(){
  if(!closed)child.kill('SIGTERM');
  const force=setTimeout(()=>{if(!closed)child.kill('SIGKILL');},10000);force.unref();
  try{await completion.catch(()=>{});}finally{clearTimeout(force);}
 }};
}
function prepareStandaloneAssets(){
 const frontend=path.join(ROOT,'frontend'),standalone=path.join(frontend,'.next/standalone');
 fs.cpSync(path.join(frontend,'public'),path.join(standalone,'public'),{recursive:true});
 fs.cpSync(path.join(frontend,'.next/static'),path.join(standalone,'.next/static'),{recursive:true});
}
async function ready(server,signal){
 const deadline=Date.now()+45000;
 while(Date.now()<deadline){if(signal?.aborted||server.exited())throw Error('Next startup stopped');
  try{const response=await fetch(ORIGIN+'/login',{signal:AbortSignal.timeout(1000)});if(response.ok)return;}catch{}
  await new Promise(resolve=>setTimeout(resolve,200));}
 throw Error('Next readiness timed out');
}
async function visual(identity,projectId,signal){
 const req=createRequire(path.join(ROOT,'frontend/package.json')),{chromium,expect}=req('@playwright/test');
 const browser=await chromium.launch({headless:true});
 let phase='login_form';
 try{
  const context=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});
  await context.route('**/*',route=>allowedRequest(route.request().url(),projectId)?route.continue():route.abort());
  const page=await context.newPage();page.setDefaultTimeout(20000);page.setDefaultNavigationTimeout(30000);
  const active=()=>{if(signal?.aborted)throw Error('Visual check cancelled');};
  active();await page.goto(ORIGIN+'/login');
  const email=page.getByLabel('Email',{exact:true}),password=page.getByLabel('Contrase\u00f1a',{exact:true});
  await expect(email).toBeVisible();await expect(password).toBeVisible();
  const submit=page.locator('form button[type="submit"]');
  phase='wrong_password';await email.fill(identity.email);await password.fill('Wrong!'+randomBytes(24).toString('base64url'));await submit.click();
  await expect(page.getByRole('alert')).toHaveText('No se pudo iniciar sesión. Revisa tus credenciales o recupera el acceso.');
  await expect(page).toHaveURL(ORIGIN+'/login');active();
  phase='valid_login';await password.fill(identity.password);await submit.click();
  await expect(page.getByRole('heading',{name:'Verifica tu correo',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Seguir leyendo noticias',exact:true}).click();
  await expect(page).toHaveURL(ORIGIN+'/');
  const profile=page.locator('aside:visible a[href="/profile"]');await expect(profile).toBeVisible();
  const reject=page.getByRole('button',{name:'Rechazar',exact:true});if(await reject.isVisible())await reject.click();
  phase='reload_persistence';active();await page.reload();await expect(profile).toBeVisible();
  phase='signed_in_login_verification';await page.goto(ORIGIN+'/login');
  await expect(page.getByRole('heading',{name:'Verifica tu correo',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Seguir leyendo noticias',exact:true}).click();await expect(page).toHaveURL(ORIGIN+'/');await expect(profile).toBeVisible();
  phase='visual_logout';active();await page.getByRole('button',{name:/^(Salir|Cerrar sesi\u00f3n)$/}).last().click();
  await page.goto(ORIGIN+'/login');await expect(email).toBeVisible();await expect(password).toBeVisible();
  await expect(profile).toHaveCount(0);
  return['login_form','wrong_password','valid_login','reload_persistence','signed_in_login_verification','visual_logout'];
 }catch{throw Object.assign(Error('Visual Firebase check failed'),{visualStage:phase});}
 finally{await browser.close();}
}
async function run(inherited=process.env,dependencies={}){
 const config=configuration(inherited); // Guard before filesystem, build, sockets or cloud access.
 const raw=(dependencies.readPublic||(()=>JSON.parse(fs.readFileSync(PUBLIC_FILE,'utf8'))))();
 const publicValues=publicConfiguration(config,raw),env=browserEnvironment(publicValues,inherited);
 const release=(dependencies.acquireLock||acquireLock)();
 let admin,server,identity,attempted=false,stage='preflight',cases=[],failedStage=null,cleanupFailed=false;
 const active=()=>{if(dependencies.signal?.aborted)throw Error('Validation cancelled');};
 try{
  active();await(dependencies.assertFreePort||assertFreePort)(PORT);
  stage='production-build';
  for(const entry of commands('verity-frontend','build'))await(dependencies.execute||execute)(entry.executable,entry.args,{cwd:entry.cwd,env,capture:true,timeout:600000,signal:dependencies.signal});
  active();stage='standalone-assets';(dependencies.prepareAssets||prepareStandaloneAssets)();
  active();stage='next-start';server=(dependencies.startNext||startNext)(env);await(dependencies.ready||ready)(server,dependencies.signal);
  active();stage='create-temporary-user';admin=await(dependencies.adapter||adapter)(config);
  identity={uid:'verity-validation-'+randomUUID(),displayName:'verity-validation:'+randomUUID(),email:'verity-validation-'+randomUUID()+'@example.invalid',password:'Vn!'+randomBytes(32).toString('base64url')};
  attempted=true;const account=await admin.create(identity);
  if(account.uid!==identity.uid||account.displayName!==identity.displayName||account.email!==identity.email)throw Error('Unexpected created identity');
  active();stage='visual-login-protocol';cases=await(dependencies.visual||visual)(identity,config.projectId,dependencies.signal);
  if(JSON.stringify(cases)!==JSON.stringify(['login_form','wrong_password','valid_login','reload_persistence','signed_in_login_verification','visual_logout']))throw Error('Visual evidence incomplete');
 }catch(error){failedStage=['login_form','wrong_password','valid_login','reload_persistence','signed_in_login_verification','visual_logout'].includes(error?.visualStage)?error.visualStage:stage;}
 finally{
  if(admin&&attempted){try{
   let account;try{account=await admin.get(identity.uid);}catch(error){if(error?.code!=='auth/user-not-found')throw error;}
   if(account){if(account.uid!==identity.uid||account.displayName!==identity.displayName||account.email!==identity.email||!identity.uid.startsWith('verity-validation-'))throw Error('Unowned cleanup refused');await admin.delete(identity.uid);}
  }catch{cleanupFailed=true;}}
  if(admin)try{await admin.close();}catch{cleanupFailed=true;}
  if(server)try{await server.stop();await(dependencies.assertPortReleased||assertFreePort)(PORT);}catch{cleanupFailed=true;}
  try{release();}catch{cleanupFailed=true;}
 }
 return{version:'verity-firebase-browser-result/v1',status:failedStage||cleanupFailed?'failed':'passed',evidence:dependencies.adapter||dependencies.visual?'simulated_protocol_only':'real_staging_firebase_and_browser',
 cases,failedStage,cleanupFailed,temporaryUserDeleted:attempted&&!cleanupFailed,privateValuesLogged:false,
 backendApiValidated:false,databaseValidated:false,googlePopupValidated:false,deployed:false};
}
async function main(argv,dependencies={}){
 const write=dependencies.write||console.log;
 if(!argv.length||(argv.length===1&&argv[0]==='plan')){write(JSON.stringify(plan(),null,2));return 0;}
 if(argv.length!==1||argv[0]!=='run')throw Error('Use plan or run');
 const result=await run(dependencies.env||process.env,dependencies);write(JSON.stringify(result));return result.status==='passed'?0:1;
}
if(require.main===module){const controller=new AbortController();for(const event of ['SIGINT','SIGTERM'])process.once(event,()=>controller.abort());
 main(process.argv.slice(2),{signal:controller.signal}).then(code=>{process.exitCode=code;}).catch(()=>{console.error('Visual Firebase staging validation refused. No private values are shown.');process.exitCode=1;});}
module.exports={PORT,ORIGIN,FIELDS,plan,publicConfiguration,browserEnvironment,allowedRequest,acquireLock,adapter,startNext,ready,visual,run,main};
