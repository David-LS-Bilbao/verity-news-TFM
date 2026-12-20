'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const runner=require('../../tools/ci/ecosystem.cjs');
const {allowedAuth}=require('./ecosystem-server.cjs');
const {allowedBrowser}=require('./ecosystem-browser.cjs');
const config={projectId:'verity-news-staging-768c7',clientEmail:'private@example.invalid',privateKey:'private-fixture-not-real',webApiKey:'public-fixture'};
const raw={projectId:config.projectId,apiKey:config.webApiKey,authDomain:config.projectId+'.firebaseapp.com',storageBucket:config.projectId+'.appspot.com',messagingSenderId:'123456',appId:'1:123456:web:fixture'};
test('ecosystem seed accepts only the idle migration row and empty application tables',async()=>{
 const {assertFreshVerity}=require('./ecosystem-fixture.cjs');
 const idle={id:'global',active_operation_id:null};
 function database(states,count='0'){
  return {async query(sql){
   if(sql.includes('pg_tables'))return {rows:(states===null?['users']:['admin_authority_state','users']).map(tablename=>({tablename}))};
   if(sql==='SELECT id, active_operation_id FROM public.admin_authority_state')return {rows:states};
   assert.equal(sql,'SELECT count(*) count FROM public."users"');
   return {rows:[{count}]};
  }};
 }
 await assertFreshVerity(database([idle]));
 await assert.rejects(assertFreshVerity(database(null)),/Missing authority migration/);
 for(const rows of [[],[idle,idle],[{...idle,id:'other'}],[{...idle,active_operation_id:'pending'}]]){
  await assert.rejects(assertFreshVerity(database(rows)),/idle global/);
 }
 await assert.rejects(assertFreshVerity(database([idle],'1')),/nonempty/);
});

function fake(options={}){
 const events=[],users=new Map();let claimCalls=0;
 const auth={async createUser(user){events.push('create-user');users.set(user.uid,{...user});if(options.uncertainCreate)throw Error('Creation response lost');return user;},async getUser(uid){if(!users.has(uid))throw Object.assign(Error('not found'),{code:'auth/user-not-found'});return users.get(uid);},async deleteUser(uid){events.push('delete-user');users.delete(uid);},async setCustomUserClaims(){claimCalls++;}};
 const d={configuration:()=>config,readPublic:()=>raw,acquireLock:module=>{events.push('lock-'+module);return()=>events.push('unlock-'+module);},assertFreePort:async()=>{},ownership:{create(){events.push('own');},remove(){events.push('unown');}},async execute(exe,args,opts){
  assert.ok(!Object.values(opts.env).includes('inherited-secret'));
  if(args.includes('down')){events.push('down');if(options.cleanupFailure)throw Error('cleanup');return '';}
  if(args.includes('up')){events.push('up');if(options.upFailure)throw Error('partial startup');return '';}
  if(args.includes('inspect'))return options.remote?'tcp://remote.invalid:2376':(process.platform==='win32'?'npipe:////./pipe/docker_engine':'unix:///var/run/docker.sock');
  if(args.includes('info'))return 'linux';
  if(args.includes('ls'))return options.existing?'existing-resource':'';
  events.push('command');return '';
 },firebase:async()=>({auth,close:async()=>events.push('firebase-close')}),tokenFor:async()=> 'token-never-output',seed:async()=>({sha256:'fixture'}),snapshot:async()=>({sha256:options.changed?'changed':'fixture'}),startChild(){events.push('server');return{exited:()=>false,stop:async()=>events.push('stop-server')};},ready:async()=>{},runChecks:async()=>{if(options.checkFailure)throw Object.assign(Error('assertion'),{check:'own_profile_0'});return['real-check-fixture'];},network:async()=>({blockedRequests:options.networkFailure?1:0})};
 return{d,events,users,get claimCalls(){return claimCalls;}};
}
test('default plan never resolves configuration or executes external work',async()=>{const output=[];assert.equal(await runner.main([],{write:x=>output.push(x),configuration(){throw Error('must not run');},execute(){throw Error('must not run');}}),0);assert.equal(JSON.parse(output[0]).project,'verity-v2-ecosystem');});
test('invalid private staging configuration is refused before even reading public config',async()=>{let touched=false;await assert.rejects(runner.run({}, {configuration(){throw Error('bad staging');},readPublic(){touched=true;}}));assert.equal(touched,false);});
test('only the agreed staging project is accepted',async()=>{await assert.rejects(runner.run({}, {configuration:()=>({...config,projectId:'other-staging'}),readPublic(){throw Error('should not read');}}),/agreed staging/);});
test('front receives public configuration and internal secret but no private credential or inherited key',()=>{const env=runner.environments({GEMINI_API_KEY:'inherited-secret',FIREBASE_PRIVATE_KEY:'inherited-secret'},config,{NEXT_PUBLIC_FIREBASE_API_KEY:config.webApiKey},'local-secret');assert.equal(env.front.FIREBASE_PRIVATE_KEY,undefined);assert.equal(env.front.FIREBASE_CLIENT_EMAIL,undefined);assert.equal(env.front.ADMIN_API_SECRET,'local-secret');assert.equal(env.front.NEXT_PUBLIC_API_URL,'http://127.0.0.1:3160');for(const kind of ['verity','mba']){assert.equal(env[kind].FIREBASE_PRIVATE_KEY,config.privateKey);assert.equal(env[kind].VERITY_AI_ENABLED,'false');assert.equal(env[kind].GEMINI_API_KEY,'');assert.equal(env[kind].BIAS_AI_PROVIDER,'disabled');}});
test('network guard allows Firebase OAuth and certificate endpoints but denies AI, HTTP and disguised hosts',()=>{for(const url of ['https://oauth2.googleapis.com/token','https://identitytoolkit.googleapis.com/v1/accounts:lookup','https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'])assert.equal(allowedAuth(url),true);for(const url of ['https://generativelanguage.googleapis.com/v1','https://api.jina.ai','https://identitytoolkit.googleapis.com.evil.invalid','http://oauth2.googleapis.com/token','https://oauth2.googleapis.com:8443/token','https://user:pass@oauth2.googleapis.com/token'])assert.equal(allowedAuth(url),false);});
test('browser only allows three local services and the guarded Firebase project',()=>{assert.equal(allowedBrowser('http://127.0.0.1:3164/profile',config.projectId),true);assert.equal(allowedBrowser('https://identitytoolkit.googleapis.com/v1',config.projectId),true);assert.equal(allowedBrowser('https://generativelanguage.googleapis.com',config.projectId),false);assert.equal(allowedBrowser('https://other.firebaseapp.com',config.projectId),false);});
test('preexisting compose resources are neither reused nor removed and both locks release',async()=>{const f=fake({existing:true}),result=await runner.run({},f.d);assert.equal(result.failedStage,'preflight');assert.ok(!f.events.includes('own'));assert.ok(!f.events.includes('down'));assert.deepEqual(f.events.slice(-2),['unlock-mba','unlock-verity']);});
test('remote Docker refuses before creating resources',async()=>{const f=fake({remote:true}),result=await runner.run({},f.d);assert.equal(result.failedStage,'preflight');assert.ok(!f.events.includes('own'));});
test('a partial compose start is always removed after ownership is recorded',async()=>{const f=fake({upFailure:true}),result=await runner.run({},f.d);assert.equal(result.status,'failed');assert.equal(result.failedStage,'create-databases');assert.ok(f.events.indexOf('own')<f.events.indexOf('up'));assert.ok(f.events.includes('down'));assert.ok(f.events.includes('unown'));});
test('uncertain identity creation is looked up and owned identity is cleaned up',async()=>{const f=fake({uncertainCreate:true}),result=await runner.run({},f.d);assert.equal(result.failedStage,'temporary-identities');assert.equal(f.users.size,0);assert.equal(f.events.filter(x=>x==='delete-user').length,1);assert.ok(f.events.includes('down'));});
test('a real-check failure stops all children, deletes all owned identities and removes databases',async()=>{const f=fake({checkFailure:true}),result=await runner.run({},f.d);assert.equal(result.failedCheck,'own_profile_0');assert.equal(result.cleanup,'completed');assert.equal(f.events.filter(x=>x==='stop-server').length,3);assert.equal(f.users.size,0);assert.ok(f.events.includes('down'));assert.equal(result.privateValuesLogged,false);});
test('changed MBA snapshot fails the gate even when functional checks pass',async()=>{const f=fake({changed:true}),result=await runner.run({},f.d);assert.equal(result.failedStage,'readonly-and-network-evidence');assert.equal(result.status,'failed');assert.equal(f.users.size,0);});
test('any blocked provider attempt fails the gate',async()=>{const f=fake({networkFailure:true}),result=await runner.run({},f.d);assert.equal(result.status,'failed');assert.equal(result.failedStage,'readonly-and-network-evidence');});
test('cleanup failure fails the gate and retains the ownership marker',async()=>{const f=fake({cleanupFailure:true}),result=await runner.run({},f.d);assert.equal(result.status,'failed');assert.equal(result.cleanup,'failed');assert.ok(!f.events.includes('unown'));});
test('successful offline lifecycle is explicitly a fake, with no credential or token output',async()=>{const f=fake(),result=await runner.run({GEMINI_API_KEY:'inherited-secret'},f.d);assert.equal(result.status,'passed');assert.equal(result.cleanup,'completed');assert.equal(f.users.size,0);assert.equal(f.claimCalls,1);assert.ok(result.checks.includes('mba_database_unchanged'));for(const secret of ['token-never-output',config.privateKey,config.clientEmail,'inherited-secret'])assert.ok(!JSON.stringify(result).includes(secret));});
test('identity cleanup ownership requires all three immutable fixture fields',()=>{const user=runner.identity();assert.equal(runner.owns(user,user),true);for(const key of ['uid','email','displayName'])assert.equal(runner.owns(user,{...user,[key]:'someone-else'}),false);});

test('network wrappers count and reject denied requests before touching the transport',async()=>{
 const {execFileSync}=require('node:child_process');
 const script=`const assert=require('node:assert/strict');const https=require('node:https');let calls=0;https.request=()=>{calls++;return {synthetic:true};};globalThis.fetch=async()=>({synthetic:true});const {networkGuard}=require('./tests/harness/ecosystem-server.cjs');const state=networkGuard();assert.throws(()=>https.request('https://generativelanguage.googleapis.com/v1'));assert.throws(()=>fetch('https://api.jina.ai'));assert.equal(calls,0);assert.equal(state.blockedRequests,2);https.request({hostname:'oauth2.googleapis.com',path:'/token'});assert.equal(calls,1);assert.equal(state.authRequests,1);assert.throws(()=>https.request('https://www.googleapis.com/unrelated'));assert.equal(calls,1);`;
 execFileSync(process.execPath,['-e',script],{cwd:require('node:path').resolve(__dirname,'../..'),stdio:'pipe'});
});
test('fixture refuses missing explicit disposable targets before importing a DB client',async()=>{
 const fixture=require('./ecosystem-fixture.cjs');let called=false;
 await assert.rejects(fixture.withVerity({},()=>{called=true;}));assert.equal(called,false);
});
test('occupied application port refuses before build, database creation or Firebase',async()=>{
 const f=fake();f.d.assertFreePort=async port=>{if(port===3164)throw Error('occupied');};
 const result=await runner.run({},f.d);assert.equal(result.failedStage,'preflight');assert.ok(!f.events.includes('own'));assert.ok(!f.events.includes('create-user'));assert.ok(!f.events.includes('server'));
});
test('cancellation before the first mutation still releases both locks',async()=>{
 const f=fake();f.d.signal=AbortSignal.abort();const result=await runner.run({},f.d);
 assert.equal(result.status,'failed');assert.ok(!f.events.includes('own'));assert.deepEqual(f.events,['lock-verity','lock-mba','unlock-mba','unlock-verity']);
});
test('unowned identity is never deleted and the cleanup failure is explicit',async()=>{
 const f=fake();const original=f.d.firebase;f.d.firebase=async()=>{const adapter=await original();const get=adapter.auth.getUser;adapter.auth.getUser=async uid=>({...await get(uid),displayName:'unowned'});return adapter;};
 const result=await runner.run({},f.d);assert.equal(result.cleanup,'failed');assert.equal(f.events.filter(event=>event==='delete-user').length,0);assert.equal(f.users.size,3);
});

test('startup diagnostics only retain allowlisted phase/category and numeric TypeScript codes',()=>{
 const {startupDiagnostic}=require('./ecosystem-server.cjs');
 const safe=startupDiagnostic({name:'TSError',message:'private-token',stack:'private-stack',startupPhase:'server-import',diagnosticCodes:[2345,2345,'private-token',-1]},'verity');
 assert.deepEqual(safe.typescriptCodes,[2345]);assert.equal(safe.category,'typescript');
 assert.ok(!JSON.stringify(safe).includes('private'));
 const parsed=runner.parseStartupDiagnostic('ECOSYSTEM_DIAGNOSTIC '+JSON.stringify({...safe,privateKey:'private-token'}));assert.deepEqual(parsed,safe);
 assert.equal(runner.parseStartupDiagnostic('private-token'),null);
 assert.equal(startupDiagnostic({message:'JINA_API_KEY is required',startupPhase:'dependency-container'},'verity').category,'JINA_KEY_REQUIRED');
 const hostile=runner.parseStartupDiagnostic('ECOSYSTEM_DIAGNOSTIC '+JSON.stringify({event:'ecosystem-startup-failed',kind:'private-token',phase:'private-token',category:'private-token',typescriptCodes:['private-token']}));assert.ok(!JSON.stringify(hostile).includes('private-token'));
});
test('child exit captures sanitized diagnostic and exit code but never raw stderr',async()=>{
 const path=require('node:path');
 const diagnostic={event:'ecosystem-startup-failed',kind:'verity',phase:'dependency-container',category:'JINA_KEY_REQUIRED',typescriptCodes:[]};
 const script='console.error("raw-private-token");console.error('+JSON.stringify('ECOSYSTEM_DIAGNOSTIC '+JSON.stringify(diagnostic))+');process.exitCode=1;';
 const child=runner.startChild(process.execPath,['-e',script],path.resolve(__dirname,'../..'),require('../../tools/ci/checks.cjs').environment('unit',process.env));
 try{for(let index=0;index<100&&!child.exited();index++)await new Promise(resolve=>setTimeout(resolve,10));assert.equal(child.exited(),true);const safe=child.diagnostic();assert.equal(safe.exitCode,1);assert.equal(safe.unexpectedStderr,true);assert.equal(safe.startup.category,'JINA_KEY_REQUIRED');assert.ok(!JSON.stringify(safe).includes('raw-private-token'));}finally{await child.stop();}
});

test('Google Firebase certificate permits the SDK encoded at-sign with the same exact path restriction',()=>{
 const {allowedAuth,networkCategory}=require('./ecosystem-server.cjs');
 const encoded='https://www.googleapis.com/robot/v1/metadata/x509/securetoken%40system.gserviceaccount.com';
 assert.equal(allowedAuth(encoded),true);assert.deepEqual(networkCategory(encoded),{host:'www.googleapis.com',path:'firebase-certificates'});
 assert.equal(allowedAuth(encoded+'/unrelated'),false);assert.equal(allowedAuth('https://www.googleapis.com/robot/v1/metadata/x509/other%40system.gserviceaccount.com'),false);
});
test('HTTP failure evidence cannot copy response bodies, tokens, URLs or unknown codes',()=>{
 const {responseDiagnostic}=require('./ecosystem-browser.cjs');
 assert.deepEqual(responseDiagnostic('http://127.0.0.1:3160',503,{code:'IDENTITY_UNAVAILABLE',token:'private-token',error:'private-body'}),{service:'verity',status:503,code:'IDENTITY_UNAVAILABLE',transport:null});
 const hostile=responseDiagnostic('https://private-host.invalid/private-token',900,{code:'private-token'},'private-token');assert.deepEqual(hostile,{service:'unknown',status:null,code:null,transport:null});assert.ok(!JSON.stringify(hostile).includes('private'));
});
test('failed assertion captures network counters before child cleanup and retains safe HTTP diagnosis',async()=>{
 const f=fake();f.d.runChecks=async()=>{throw Object.assign(Error('private-body'),{check:'own_profile_0',responseDiagnostic:{service:'verity',status:503,code:'IDENTITY_UNAVAILABLE',body:'private-token'},completedChecks:['anonymous_profile_denied']});};
 f.d.network=async()=>{f.events.push('network');return{authRequests:2,blockedRequests:1,blockedCategories:[{host:'www.googleapis.com',path:'firebase-certificates',url:'private-token'}]};};
 const result=await runner.run({},f.d);assert.equal(result.status,'failed');assert.equal(result.failureResponse.status,503);assert.equal(result.failureResponse.code,'IDENTITY_UNAVAILABLE');assert.equal(result.networkEvidence.length,2);assert.equal(result.networkEvidence[0].blockedRequests,1);assert.ok(f.events.indexOf('network')<f.events.indexOf('stop-server'));assert.deepEqual(result.checks,['anonymous_profile_denied']);assert.ok(!JSON.stringify(result).includes('private-token'));assert.ok(!JSON.stringify(result).includes('private-body'));
});
test('network evidence sanitizes arbitrary host/path strings and invalid counters',()=>{
 const safe=runner.safeNetwork({authRequests:'private-token',blockedRequests:-1,blockedCategories:[{host:'private-token',path:'private-token'}],url:'private-token'});
 assert.deepEqual(safe,{authRequests:null,blockedRequests:null,blockedCategories:[{host:'other',path:'other'}]});
});

test('installed gtoken requests the exact Google legacy OAuth endpoint permitted by the guard',async()=>{
 const path=require('node:path'),{createRequire}=require('node:module'),{generateKeyPairSync}=require('node:crypto');
 const req=createRequire(path.resolve(__dirname,'../../backend/package.json'));
 const {GoogleToken}=req('gtoken');const {allowedAuth,networkCategory}=require('./ecosystem-server.cjs');
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
 let requests=0;const token=new GoogleToken({email:'synthetic@example.invalid',key:privateKey,scope:'https://www.googleapis.com/auth/cloud-platform',transporter:{async request(options){requests++;assert.equal(options.method,'POST');assert.equal(options.url,'https://www.googleapis.com/oauth2/v4/token');assert.equal(allowedAuth(options.url),true);assert.deepEqual(networkCategory(options.url),{host:'www.googleapis.com',path:'oauth-token'});return{data:{access_token:'synthetic-offline-token',expires_in:3600}};}}});
 await token.getToken();assert.equal(requests,1);
 for(const url of ['https://www.googleapis.com/oauth2/v4/token/unrelated','https://www.googleapis.com/oauth2/v4/revoke','http://www.googleapis.com/oauth2/v4/token'])assert.equal(allowedAuth(url),false);
});
test('installed Firebase SDK certificate request options are recognized without opening a socket',async()=>{
 const {execFileSync}=require('node:child_process'),path=require('node:path');
 const script=`const assert=require('node:assert/strict'),path=require('node:path'),https=require('node:https'),{EventEmitter}=require('node:events'),{createRequire}=require('node:module');const req=createRequire(path.resolve('backend/package.json'));const {allowedAuth,networkCategory}=require('./tests/harness/ecosystem-server.cjs');let requests=0;https.request=options=>{requests++;assert.equal(options.protocol,'https:');assert.equal(options.port,'443');assert.equal(options.hostname,'www.googleapis.com');assert.equal(allowedAuth(options),true);assert.equal(networkCategory(options).path,'firebase-certificates');const request=new EventEmitter();request.end=()=>queueMicrotask(()=>request.emit('error',Object.assign(Error('offline intercepted'),{code:'EOFFLINE'})));return request;};const {UrlKeyFetcher}=req(path.resolve('backend/node_modules/firebase-admin/lib/utils/jwt.js'));new UrlKeyFetcher('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com').fetchPublicKeys().then(()=>{process.exitCode=1;},()=>assert.equal(requests,1));`;
 execFileSync(process.execPath,['-e',script],{cwd:path.resolve(__dirname,'../..'),stdio:'pipe'});
});

test('browser failure preserves previously passed HTTP and browser checks with a categorical matcher',async()=>{
 const {withCompletedChecks,assertionKind}=require('./ecosystem-browser.cjs');
 const source=Object.assign(Error('private-token'),{check:'browser_profile_b_value',assertionKind:assertionKind({matcherResult:{name:'toHaveValue',actual:'private-token'}}),completedChecks:['browser_login_a_route','browser_reload_a_identity']});
 let caught;try{await withCompletedChecks(['own_profile_0','observer_both_sources_overview'],async()=>{throw source;});}catch(error){caught=error;}
 assert.deepEqual(caught.completedChecks,['own_profile_0','observer_both_sources_overview','browser_login_a_route','browser_reload_a_identity']);assert.equal(caught.assertionKind,'value');assert.equal(assertionKind({matcherResult:{name:'constructor'}}),'browser-action');
 const f=fake();f.d.runChecks=async()=>{throw caught;};const result=await runner.run({},f.d);assert.deepEqual(result.checks,caught.completedChecks);assert.equal(result.failedCheck,'browser_profile_b_value');assert.equal(result.failureAssertion,'value');assert.ok(!JSON.stringify(result).includes('private-token'));
});

test('owned MBA can stop for degradation checks while its zero-provider evidence is retained',async()=>{
 const f=fake();f.d.runChecks=async({stopMba})=>{await stopMba();return ['mba_shutdown_isolated'];};
 const result=await runner.run({},f.d);assert.equal(result.status,'passed');
 assert.equal(result.networkEvidence.find(source=>source.service==='mba').stoppedAfterCapture,true);
 assert.equal(result.networkEvidence.find(source=>source.service==='mba').blockedRequests,0);
 assert.equal(f.users.size,0);assert.ok(f.events.includes('down'));
});
test('non-auth traffic prevents intentional MBA shutdown from hiding a provider attempt',async()=>{
 const f=fake({networkFailure:true});f.d.runChecks=async({stopMba})=>{await stopMba();return [];};
 const result=await runner.run({},f.d);assert.equal(result.status,'failed');assert.equal(result.failedStage,'real-chain-checks');
 assert.equal(f.users.size,0);assert.ok(f.events.includes('down'));
});
