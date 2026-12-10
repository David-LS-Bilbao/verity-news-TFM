// Full-chain local validation. Default is inert; run requires explicit guarded Firebase staging.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process'),{createRequire}=require('node:module');
const {randomUUID,randomBytes}=require('node:crypto');
const assert=require('node:assert/strict');
const ci=require('./integration.cjs'),checks=require('./checks.cjs');
const {configuration,verifiedSignInToken}=require('../firebase/validate.cjs');
const {publicConfiguration,browserEnvironment}=require('../firebase/browser.cjs');
const fixture=require('../../tests/harness/ecosystem-fixture.cjs');
const browser=require('../../tests/harness/ecosystem-browser.cjs');
const ROOT=path.resolve(__dirname,'../..'),PROJECT='verity-v2-ecosystem';
const PORTS=Object.freeze([55432,55433,3160,3162,3164]);
function plan(){return{version:'verity-ecosystem/v1',commands:['plan','run'],project:PROJECT,ports:PORTS,stagingProject:'verity-news-staging-768c7',checks:['fresh isolated databases','real Firebase A/B/admin identities','real backend authorization and revocation','own profile and favorites','both Observer sources through Next','MBA public reads and denied writes without database changes','browser login/reload/logout/user isolation'],providers:'disabled; auth-only external network in backend children',excludes:['deployment','user acceptance by David','RAG quality','Google popup','paid AI','existing databases']};}
function environments(inherited,config,publicValues,secret){
 const verity=ci.integrationEnvironment('verity',inherited),mba=ci.integrationEnvironment('mba',inherited);
 const both={VERITY_TEST_DATABASE_URL:ci.TARGETS.verity.url,MBA_TEST_DATABASE_URL:ci.TARGETS.mba.url,INTEGRATION_DATABASE_DISPOSABLE:'1'};
 const privateValues={FIREBASE_PROJECT_ID:config.projectId,FIREBASE_CLIENT_EMAIL:config.clientEmail,FIREBASE_PRIVATE_KEY:config.privateKey};
 const disabled={VERITY_READER_RSS_ENABLED:'false',VERITY_AI_ENABLED:'false',BIAS_AI_PROVIDER:'disabled',VERITY_BACKGROUND_JOBS_ENABLED:'false',VERITY_VECTOR_BOOTSTRAP_ENABLED:'false',VERITY_PRICING_BOOTSTRAP_ENABLED:'false',MBA_PRICING_BOOTSTRAP_ENABLED:'false',GEMINI_API_KEY:'',GOOGLE_API_KEY:'',JINA_API_KEY:'',CORS_ORIGIN:browser.ORIGIN};
 return{verity:{...verity,...both,...privateValues,...disabled,ADMIN_API_SECRET:secret,NODE_ENV:'production'},mba:{...mba,...both,...privateValues,...disabled,ADMIN_API_SECRET:secret,NODE_ENV:'production'},front:{...browserEnvironment(publicValues,inherited),...disabled,NEXT_PUBLIC_API_URL:browser.VERITY,NEXT_PUBLIC_MBA_API_URL:browser.MBA,MBA_API_BASE_URL:browser.MBA+'/api',AI_USAGE_VERITY_API_URL:browser.VERITY,AI_USAGE_MBA_API_URL:browser.MBA,ADMIN_API_SECRET:secret}};
}
function parseStartupDiagnostic(line){
 if(typeof line!=='string'||!line.startsWith('ECOSYSTEM_DIAGNOSTIC '))return null;
 try{const value=JSON.parse(line.slice(21));
 const {startupDiagnostic}=require('../../tests/harness/ecosystem-server.cjs');
 if(value.event!=='ecosystem-startup-failed')return null;
 // Reconstruct through the fixed allowlist; no child string is copied unchecked.
 const error={startupPhase:value.phase,name:value.category==='typescript'?'TSError':value.category==='syntax'?'SyntaxError':'Error',code:value.category,diagnosticCodes:value.typescriptCodes};
 return startupDiagnostic(error,value.kind);
 }catch{return null;}
}
function startChild(executable,args,cwd,env){
 const child=spawn(executable,args,{cwd,env,shell:false,stdio:['pipe','ignore','pipe']});
 let exited=false,failed=false,exitCode=null,exitSignal=null,diagnostic=null,unexpectedStderr=false,pending='';
 const kind=args.includes('verity')?'verity':args.includes('mba')?'mba':'next';
 child.stderr.setEncoding('utf8');child.stderr.on('data',chunk=>{
  // A bounded temporary line buffer is never emitted or included in evidence.
  pending=(pending+chunk).slice(-8192);let index;
  while((index=pending.indexOf('\n'))>=0){const line=pending.slice(0,index).trim();pending=pending.slice(index+1);const safe=parseStartupDiagnostic(line);if(safe)diagnostic=safe;else if(line)unexpectedStderr=true;}
 });
 const completion=new Promise(resolve=>{child.once('error',()=>{failed=true;});child.once('close',(code,signal)=>{exited=true;exitCode=Number.isInteger(code)?code:null;exitSignal=['SIGTERM','SIGKILL','SIGINT'].includes(signal)?signal:null;resolve();});});
 return{exited:()=>exited||failed,diagnostic:()=>({kind,exitCode,exitSignal,spawnFailed:failed,unexpectedStderr,startup:diagnostic}),async stop(){
  if(!exited){if(child.stdin.writable)child.stdin.end('stop\n');child.kill('SIGTERM');}
  const force=setTimeout(()=>{if(!exited)child.kill('SIGKILL');},10000);force.unref();
  try{await completion;}finally{clearTimeout(force);}
 }};
}
async function ready(server,url,signal){
 const deadline=Date.now()+60000;
 while(Date.now()<deadline){if(server.exited()||signal?.aborted)throw Error('Server startup interrupted');
  try{const response=await fetch(url,{signal:AbortSignal.timeout(1000)});if(response.ok)return;}catch{}
  await new Promise(resolve=>setTimeout(resolve,200));
 }throw Error('Server readiness timed out');
}
async function firebase(config){
 const req=createRequire(path.join(ROOT,'backend/package.json')),sdk=req('firebase-admin/app');
 const app=sdk.initializeApp({projectId:config.projectId,credential:sdk.cert({projectId:config.projectId,clientEmail:config.clientEmail,privateKey:config.privateKey})},'ecosystem-'+randomUUID());
 return{auth:req('firebase-admin/auth').getAuth(app),close:()=>sdk.deleteApp(app)};
}
function identity(){return{uid:'verity-validation-'+randomUUID(),displayName:'verity-validation:'+randomUUID(),email:'verity-validation-'+randomUUID()+'@example.invalid',password:'Vn!'+randomBytes(32).toString('base64url')};}
function owns(expected,actual){return expected.uid===actual.uid&&expected.displayName===actual.displayName&&expected.email===actual.email&&expected.uid.startsWith('verity-validation-')&&expected.email.endsWith('@example.invalid');}
async function tokenFor(auth,user,config){
 const customToken=await auth.createCustomToken(user.uid);
 const response=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key='+encodeURIComponent(config.webApiKey),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:customToken,returnSecureToken:true}),redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('Temporary Firebase sign-in failed');
 return verifiedSignInToken(auth,user.uid,await response.json());
}
function safeNetwork(state){
 const {HOSTS}=require('../../tests/harness/ecosystem-server.cjs');
 const count=value=>Number.isSafeInteger(value)&&value>=0?value:null;
 return{authRequests:count(state?.authRequests),blockedRequests:count(state?.blockedRequests),blockedCategories:Array.isArray(state?.blockedCategories)?state.blockedCategories.slice(0,10).map(item=>({host:HOSTS.has(item?.host)?item.host:item?.host==='unparsed'?'unparsed':'other',path:['firebase-certificates','oauth-token','identity-api'].includes(item?.path)?item.path:'other'})):[]};
}
async function readNetwork(origin){const response=await fetch(origin+'/__harness/network',{signal:AbortSignal.timeout(1500)});if(!response.ok)throw Error('Missing network evidence');return response.json();}
async function run(inherited=process.env,d={}){
 const config=(d.configuration||configuration)(inherited);
 if(config.projectId!=='verity-news-staging-768c7')throw Error('Only the agreed staging project is allowed');
 const raw=(d.readPublic||(()=>JSON.parse(fs.readFileSync(path.join(ROOT,'tmp/firebase-browser/web-config.json'),'utf8'))))();
 const values=publicConfiguration(config,raw),env=environments(inherited,config,values,randomBytes(32).toString('base64url'));
 const execute=d.execute||ci.execute,release=[],servers=[],attempted=[];
 const compose=['compose','-f',path.join(ROOT,'tests/harness/compose.integration.yml'),'-p',PROJECT];
 const marker=path.join(ROOT,'tmp',PROJECT+'.owned');
 const ownership=d.ownership||{create(){fs.mkdirSync(path.dirname(marker),{recursive:true});fs.writeFileSync(marker,PROJECT,{flag:'wx'});},remove(){fs.unlinkSync(marker);}};
 let stage='locks',owned=false,admin,resultChecks=[],failedStage=null,failedCheck=null,cleanupFailed=false,failureResponse=null,networkEvidence=[],failureAssertion=null,stoppedMbaEvidence=null;
 const command=(exe,args,options={})=>execute(exe,args,{cwd:ROOT,env:env.verity,capture:true,timeout:180000,signal:d.signal,...options});
 const active=()=>{if(d.signal?.aborted)throw Error('Cancelled');};
 try{
  for(const module of ['verity','mba'])release.push((d.acquireLock||ci.acquireLock)(module));
  active();stage='preflight';
  if(!ci.localEndpoint(await command('docker',['context','inspect','--format','{{.Endpoints.docker.Host}}'])))throw Error('Docker must be local');
  if(await command('docker',['info','--format','{{.OSType}}'])!=='linux')throw Error('Linux containers required');
  await command('docker',['compose','version']);
  for(const resource of ['container','network','volume'])if(await command('docker',[resource,'ls',...(resource==='container'?['-a']:[]),'--filter','label=com.docker.compose.project='+PROJECT,'--format','{{.ID}}']))throw Error('Existing ecosystem resources must not be reused');
  for(const port of PORTS)await(d.assertFreePort||ci.assertFreePort)(port);
  const entries=[...checks.commands('verity-backend','generate'),...checks.commands('mba-backend','generate'),...checks.commands('verity-frontend','build')];
  stage='generate-and-build';
  for(const entry of entries){active();await command(entry.executable,entry.args,{cwd:entry.cwd,env:entry.cwd===path.join(ROOT,'frontend')?env.front:entry.cwd===path.join(ROOT,'backend')?env.verity:env.mba,timeout:600000});}
  active();stage='create-databases';ownership.create();owned=true;
  await command('docker',[...compose,'up','-d','--wait','--wait-timeout','90','verity-test-db','mba-test-db']);
  for(const module of ['verity','mba'])await command(process.execPath,[path.join(ROOT,'tests/harness/prepare-databases.cjs'),module],{env:env[module]});
  active();stage='temporary-identities';admin=await(d.firebase||firebase)(config);
  for(let index=0;index<3;index++){active();const user=identity();attempted.push(user);const actual=await admin.auth.createUser(user);if(!owns(user,actual))throw Error('Temporary identity ownership mismatch');}
  await admin.auth.setCustomUserClaims(attempted[2].uid,{admin:true});
  const tokens=[];for(const user of attempted)tokens.push(await(d.tokenFor||tokenFor)(admin.auth,user,config));
  stage='seed-disposable-fixtures';const before=await(d.seed||fixture.seed)(env.verity,attempted);
  active();stage='start-real-servers';
  for(const kind of ['verity','mba']){const server=(d.startChild||startChild)(process.execPath,[path.join(ROOT,'tests/harness/ecosystem-server.cjs'),kind],ROOT,env[kind]);servers.push(server);await(d.ready||ready)(server,(kind==='verity'?browser.VERITY:browser.MBA)+'/health',d.signal);}
  const next=(d.startChild||startChild)(process.execPath,[path.join(ROOT,'frontend/node_modules/next/dist/bin/next'),'start','-p','3164','--hostname','127.0.0.1'],path.join(ROOT,'frontend'),env.front);servers.push(next);await(d.ready||ready)(next,browser.ORIGIN+'/login',d.signal);
  active();stage='real-chain-checks';resultChecks=await(d.runChecks||browser.runChecks)({identities:attempted,tokens,admin:admin.auth,projectId:config.projectId,signal:d.signal,stopMba:async()=>{
   if(stoppedMbaEvidence)throw Error('MBA already stopped');
   const state=safeNetwork(await(d.network||readNetwork)(browser.MBA));assert.equal(state.blockedRequests,0);
   await servers[1].stop();stoppedMbaEvidence={service:'mba',available:true,stoppedAfterCapture:true,...state};
  }});
  stage='readonly-and-network-evidence';assert.deepEqual(await(d.snapshot||fixture.snapshot)(env.mba),before);
  for(const origin of [browser.VERITY,browser.MBA]){const state=origin===browser.MBA&&stoppedMbaEvidence?stoppedMbaEvidence:await(d.network||readNetwork)(origin);assert.equal(state.blockedRequests,0);}
  resultChecks.push('mba_database_unchanged','zero_non_auth_provider_attempts');
 }catch(error){failedStage=stage;failureAssertion=['value','visibility','editable','navigation','count','comparison','timeout','browser-action'].includes(error.assertionKind)?error.assertionKind:null;failedCheck=typeof error.check==='string'?error.check:null;const value=error.responseDiagnostic;if(value)failureResponse=browser.responseDiagnostic(value.service==='verity'?browser.VERITY:value.service==='mba'?browser.MBA:value.service==='next'?browser.ORIGIN:'',value.status,{code:value.code},value.transport);if(Array.isArray(error.completedChecks))resultChecks=error.completedChecks.filter(name=>typeof name==='string'&&/^[a-z_]+[0-9]?$/.test(name));}
 finally{
  // Capture network evidence before stopping children, including on failed assertions.
  for(const [index,origin]of [browser.VERITY,browser.MBA].entries())if(servers[index]){if(index===1&&stoppedMbaEvidence){networkEvidence.push(stoppedMbaEvidence);continue;}try{networkEvidence.push({service:index===0?'verity':'mba',available:true,...safeNetwork(await(d.network||readNetwork)(origin))});}catch{networkEvidence.push({service:index===0?'verity':'mba',available:false});}}
  for(const server of servers.reverse())try{await server.stop();}catch{cleanupFailed=true;}
  if(admin){for(const user of attempted){try{let actual;try{actual=await admin.auth.getUser(user.uid);}catch(error){if(error.code==='auth/user-not-found')continue;throw error;}if(!owns(user,actual))throw Error('Refusing unowned identity cleanup');await admin.auth.deleteUser(user.uid);}catch{cleanupFailed=true;}}
   try{await admin.close();}catch{cleanupFailed=true;}}
  if(owned)try{await command('docker',[...compose,'down','--timeout','10'],{signal:undefined,timeout:60000});ownership.remove();}catch{cleanupFailed=true;}
  for(const unlock of release.reverse())try{unlock();}catch{cleanupFailed=true;}
 }
 return{version:'verity-ecosystem/v1',status:!failedStage&&!cleanupFailed?'passed':'failed',failedStage,failedCheck,failureAssertion,failureResponse,networkEvidence,checks:resultChecks,cleanup:cleanupFailed?'failed':'completed',privateValuesLogged:false,serverDiagnostics:servers.map(server=>server.diagnostic?.()||null).filter(Boolean),realFirebase:attempted.length===3,realApplicationServers:servers.length===3,aiProvidersEnabled:false,deployed:false,userAcceptance:false,ragQuality:false};
}
async function main(argv,d={}){const write=d.write||console.log;if(!argv.length||(argv.length===1&&argv[0]==='plan')){write(JSON.stringify(plan(),null,2));return 0;}if(argv.length!==1||argv[0]!=='run')throw Error('Use plan or run');const result=await run(d.env||process.env,d);write(JSON.stringify(result));return result.status==='passed'?0:1;}
module.exports={PROJECT,PORTS,plan,environments,parseStartupDiagnostic,safeNetwork,readNetwork,startChild,ready,firebase,identity,owns,tokenFor,run,main};
if(require.main===module){const controller=new AbortController();for(const name of ['SIGINT','SIGTERM'])process.once(name,()=>controller.abort());main(process.argv.slice(2),{signal:controller.signal}).then(code=>{process.exitCode=code;}).catch(()=>{console.error('Ecosystem validation refused; no private values logged.');process.exitCode=1;});}
