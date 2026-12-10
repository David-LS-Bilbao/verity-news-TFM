// Offline executor tests, not evidence of real browser/Firebase execution.
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const b=require('../../tools/firebase/browser.cjs');
const valid=()=>({FIREBASE_VALIDATION_ENVIRONMENT:'staging',FIREBASE_PROJECT_ID:'verity-staging-example',FIREBASE_STAGING_EXPECTED_PROJECT_ID:'verity-staging-example',FIREBASE_CLIENT_EMAIL:'fixture@verity-staging-example.iam.gserviceaccount.com',FIREBASE_PRIVATE_KEY:'private-not-actual-key',FIREBASE_STAGING_WEB_API_KEY:'public-test-api'});
const raw=()=>({apiKey:'public-test-api',authDomain:'verity-staging-example.firebaseapp.com',projectId:'verity-staging-example',storageBucket:'verity-staging-example.firebasestorage.app',messagingSenderId:'1234567890',appId:'1:1234567890:web:test'});
const cases=['login_form','wrong_password','valid_login','reload_persistence','signed_in_login_verification','visual_logout'];
function fake(options={}){
 const events=[],users=new Map();
 return {events,users,env:valid(),readPublic:()=>raw(),acquireLock:()=>{events.push('lock');return()=>events.push('unlock');},
  assertFreePort:async()=>{events.push('port');if(options.busy)throw Error('busy');},assertPortReleased:async()=>events.push('port-released'),
  execute:async(exe,args,config)=>{events.push('build');if(options.buildFail)throw Error('build');assert.equal(config.env.FIREBASE_PRIVATE_KEY,undefined);assert.equal(config.env.NEXT_PUBLIC_API_URL,'http://127.0.0.1:1');},
  prepareAssets:()=>{events.push('assets');if(options.assetsFail)throw Error('asset-copy');},
  startNext:()=>{events.push('next');return{stop:async()=>events.push('next-stop')};},ready:async()=>events.push('ready'),
  adapter:async()=>{events.push('admin');return{
   create:async account=>{events.push('create');users.set(account.uid,{...account});if(options.uncertainCreate)throw Error('private-error');return account;},
   get:async uid=>options.wrongMarker?{...users.get(uid),displayName:'unowned'}:users.get(uid),
   delete:async uid=>{events.push('delete');if(options.deleteFail)throw Error('private-delete-error');users.delete(uid);},
   close:async()=>events.push('admin-close'),
  };},
  visual:async identity=>{events.push('visual');assert.match(identity.uid,/^verity-validation-/);assert.match(identity.email,/@example\.invalid$/);assert.ok(identity.password.length>32);if(options.visualFail)throw Error('private-email-token-password');return options.incomplete?cases.slice(0,2):cases;},
 };
}
test('default visual command prints plan without private configuration or connection',async()=>{
 const output=[];assert.equal(await b.main([],{write:s=>output.push(JSON.parse(s))}),0);assert.equal(output[0].port,3156);
});
test('unknown commands refuse before configuration or SDK access',async()=>{
 for(const args of [['apply'],['run','extra'],['check']])await assert.rejects(b.main(args));
});
test('staging guard refuses production and emulators before public-file access',async()=>{
 for(const patch of [{FIREBASE_VALIDATION_ENVIRONMENT:'production'},{FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099'},{FIREBASE_PROJECT_ID:'verity-news-4a798',FIREBASE_STAGING_EXPECTED_PROJECT_ID:'verity-news-4a798'}]){
  const deps=fake();deps.readPublic=()=>assert.fail('public file must not be read');await assert.rejects(b.run({...valid(),...patch},deps));assert.equal(deps.events.length,0);
 }
});
test('public config checks project, key, auth host, app identity and permits only six public fields',()=>{
 const config={projectId:'verity-staging-example',webApiKey:'public-test-api'};assert.equal(Object.keys(b.publicConfiguration(config,raw())).length,6);
 const withMetadata=b.publicConfiguration(config,{...raw(),measurementId:'public-metadata',privateKey:'must-not-be-exported'});assert.equal(Object.values(withMetadata).includes('must-not-be-exported'),false);
 for(const patch of [{projectId:'production'},{apiKey:'other'},{authDomain:'evil.invalid'},{storageBucket:'other.appspot.com'},{messagingSenderId:'bad'},{appId:'1:other:web:test'}])assert.throws(()=>b.publicConfiguration(config,{...raw(),...patch}));
});
test('browser child environment never receives admin credentials or inherited executable injection',()=>{
 const env=b.browserEnvironment(b.publicConfiguration({projectId:'verity-staging-example',webApiKey:'public-test-api'},raw()),{...valid(),NODE_OPTIONS:'--require=malware'});
 for(const name of ['FIREBASE_PROJECT_ID','FIREBASE_PRIVATE_KEY','FIREBASE_CLIENT_EMAIL','NODE_OPTIONS'])assert.equal(env[name],undefined);
 assert.equal(env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,'verity-staging-example');assert.equal(env.NODE_ENV,'production');
});
test('browser network allowlist limits staging Firebase and local UI precisely',()=>{
 for(const url of ['http://127.0.0.1:3156/login','https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword','https://securetoken.googleapis.com/v1/token','https://verity-staging-example.firebaseapp.com/__/auth/iframe'])assert.equal(b.allowedRequest(url,'verity-staging-example'),true);
 for(const url of ['http://127.0.0.1:3000','https://identitytoolkit.googleapis.com.evil.invalid','http://identitytoolkit.googleapis.com','https://another-project.firebaseapp.com','https://ads.google.com','https://generativelanguage.googleapis.com','https://identitytoolkit.googleapis.com:444'])assert.equal(b.allowedRequest(url,'verity-staging-example'),false);
});
test('valid sequence creates identity only after build, port check and server readiness, then deletes it',async()=>{
 const deps=fake();const result=await b.run(valid(),deps);assert.equal(result.status,'passed');assert.equal(result.evidence,'simulated_protocol_only');assert.deepEqual(result.cases,cases);assert.equal(deps.users.size,0);
 assert.deepEqual(deps.events,['lock','port','build','assets','next','ready','admin','create','visual','delete','admin-close','next-stop','port-released','unlock']);
 assert.equal(result.backendApiValidated,false);assert.equal(result.databaseValidated,false);assert.equal(result.temporaryUserDeleted,true);
 assert.equal(JSON.stringify(result).includes('@example.invalid'),false);assert.equal(JSON.stringify(result).includes('private-not-actual-key'),false);
});
test('occupied port, failed build or missing standalone assets create no cloud identity',async()=>{
 for(const options of [{busy:true},{buildFail:true},{assetsFail:true}]){const deps=fake(options);const result=await b.run(valid(),deps);assert.equal(result.status,'failed');assert.equal(deps.events.includes('create'),false);assert.equal(deps.events.at(-1),'unlock');}
});
test('uncertain creation and failed browser checks still remove matching owned identity',async()=>{
 for(const options of [{uncertainCreate:true},{visualFail:true},{incomplete:true}]){const deps=fake(options);const result=await b.run(valid(),deps);assert.equal(result.status,'failed');assert.equal(deps.users.size,0);assert.equal(deps.events.includes('delete'),true);assert.equal(JSON.stringify(result).includes('private-error'),false);}
});
test('mismatched identity marker is never deleted and cleanup fails closed',async()=>{
 const deps=fake({wrongMarker:true});const result=await b.run(valid(),deps);assert.equal(result.status,'failed');assert.equal(result.cleanupFailed,true);assert.equal(deps.events.includes('delete'),false);assert.equal(deps.events.includes('next-stop'),true);
});
test('failed identity cleanup fails gate and still closes server and SDK',async()=>{
 const deps=fake({deleteFail:true});const result=await b.run(valid(),deps);assert.equal(result.status,'failed');assert.equal(result.temporaryUserDeleted,false);assert.equal(deps.events.includes('admin-close'),true);assert.equal(deps.events.includes('port-released'),true);
});
test('cancelled protocol creates no resources and output contains no identities or passwords',async()=>{
 const deps=fake(),controller=new AbortController();controller.abort();deps.signal=controller.signal;const output=[];deps.write=s=>output.push(s);
 assert.equal(await b.main(['run'],deps),1);assert.equal(deps.events.includes('create'),false);assert.equal(output.join('').includes('private-not-actual-key'),false);assert.equal(output.join('').includes('public-test-api'),false);
});
