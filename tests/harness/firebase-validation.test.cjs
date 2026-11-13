// Offline protocol tests: these are not evidence of a Firebase cloud execution.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const validation = require('../../tools/firebase/validate.cjs');
const valid = () => ({ FIREBASE_VALIDATION_ENVIRONMENT: 'staging', FIREBASE_PROJECT_ID: 'verity-staging-example',
 FIREBASE_STAGING_EXPECTED_PROJECT_ID: 'verity-staging-example', FIREBASE_CLIENT_EMAIL: 'fixture@verity-staging-example.iam.gserviceaccount.com',
 FIREBASE_PRIVATE_KEY: 'private-value-not-an-actual-key', FIREBASE_STAGING_WEB_API_KEY: 'private-web-value' });
function fake(options = {}) {
 const users = new Map(), tokens = new Map(), calls = [];
 let counter = 0, now = 1700000000000;
 const fail = code => { throw Object.assign(Error('private-error-must-not-escape'), { code }); };
 const user = uid => { if (!users.has(uid)) fail('auth/user-not-found'); return users.get(uid); };
 const verify = async token => {
  const identity = tokens.get(token); if (!identity) fail('auth/invalid-id-token');
  const account = user(identity.uid);
  if (account.disabled) fail('auth/user-disabled');
  if (identity.auth_time < Date.parse(account.tokensValidAfterTime)/1000) fail('auth/id-token-revoked');
  return identity;
 };
 const adapter = { evidence: 'offline-double',
  createUser: async (uid, marker) => { calls.push(['create',uid]); const account={uid,displayName:marker,disabled:false,customClaims:{},tokensValidAfterTime:new Date(0).toISOString()};
   users.set(uid,account); if(options.creationUncertain)throw Error('private-create-error');return account; },
  getUser: async uid => user(uid),
  setClaims: async (uid, claims) => { calls.push(['claims',uid]); user(uid).customClaims={...claims}; },
  updateUser: async (uid, properties) => { calls.push(['update',uid]);Object.assign(user(uid),properties); },
  deleteUser: async uid => { calls.push(['delete',uid]);if(options.cleanupFails)throw Error('private-delete-error');user(uid);users.delete(uid); },
  revoke: async uid => { calls.push(['revoke',uid]);user(uid).tokensValidAfterTime=new Date(Math.floor(now/1000)*1000).toISOString(); },
  verify,
  issue: async uid => { const account=user(uid);const token='opaque-'+(++counter);tokens.set(token,{uid,auth_time:Math.floor(now/1000),...account.customClaims});return token; },
  middlewares: ['verity','mba'].map(name=>({name,authorize:async token=>{
   if(options.authorizeFails)throw Error('private-auth-error');
   let status;
   if(token===undefined)status=401;
   else try {const identity=await verify(token);const account=user(identity.uid);status=identity.admin===true&&account.customClaims.admin===true?200:403;} catch{status=401;}
   return {status,cacheControl:'no-store'};
  }})), close:async()=>{calls.push(['close']);if(options.closeFails)throw Error('private-close-error');},
 };
 return { adapter, calls, users, clock:()=>now, sleep:async milliseconds=>{now+=milliseconds;} };
}
test('default and check never initialize SDK or network and only disclose missing variable names',async()=>{
 const output=[];let initialized=false;const deps={env:{},write:value=>output.push(JSON.parse(value)),createAdapter:async()=>{initialized=true;throw Error('must not initialize');}};
 assert.equal(await validation.main([],deps),0);assert.equal(await validation.main(['check'],deps),1);
 assert.equal(initialized,false);assert.deepEqual(output[1],{configured:false,missingVariables:validation.REQUIRED,refused:false});
 const configured=[];await validation.main(['check'],{env:valid(),write:value=>configured.push(value)});
 assert.deepEqual(JSON.parse(configured[0]),{configured:true,missingVariables:[],refused:false});assert.equal(configured.join('').includes('private'),false);
});
test('guard refuses production, mismatched projects, emulators, absent credentials and unrelated service accounts before adapter creation',async()=>{
 const variants=[{FIREBASE_VALIDATION_ENVIRONMENT:'production'},{FIREBASE_PROJECT_ID:'verity-news-4a798',FIREBASE_STAGING_EXPECTED_PROJECT_ID:'verity-news-4a798'},
 {FIREBASE_STAGING_EXPECTED_PROJECT_ID:'another-project'},{FIREBASE_AUTH_EMULATOR_HOST:'localhost:9099'},
 {FIREBASE_DATABASE_EMULATOR_HOST:'localhost:9000'},{FIRESTORE_EMULATOR_HOST:'localhost:8080'},
 {FIREBASE_PRIVATE_KEY:''},{FIREBASE_PRIVATE_KEY:'REPLACE_PRIVATELY'},
 {FIREBASE_STAGING_WEB_API_KEY:'REPLACE_PRIVATELY'},
 {FIREBASE_CLIENT_EMAIL:'your-staging-service-account@verity-staging-example.iam.gserviceaccount.com'},
 {FIREBASE_CLIENT_EMAIL:'admin@production.iam.gserviceaccount.com'}];
 for(const change of variants){let initialized=false;await assert.rejects(validation.run({...valid(),...change},{createAdapter:async()=>{initialized=true;}}));assert.equal(initialized,false);}
});
test('unknown commands and extra arguments never initialize the adapter',async()=>{
 for(const args of [['run','extra'],['delete'],['check','extra']])await assert.rejects(validation.main(args,{env:valid()}));
});
test('offline protocol exercises both modules and reports simulated evidence, never cloud validation',async()=>{
 const f=fake();const result=await validation.run(valid(),{createAdapter:async()=>f.adapter,clock:f.clock,sleep:f.sleep});
 assert.equal(result.status,'passed');assert.equal(result.evidence,'simulated_protocol_only');assert.equal(result.cleanup,'completed');
 assert.equal(result.cases.length,24);assert.equal(result.attemptedTemporaryUsers,2);assert.equal(f.users.size,0);
 assert.equal(result.cases.filter(c=>c.case==='claim-granted-old-token'&&c.status===403).length,2);
 assert.equal(result.cases.filter(c=>c.case==='refresh-revoked-token'&&c.status===401).length,2);
 assert.equal(result.cases.filter(c=>c.case==='deleted-user'&&c.status===401).length,2);
 const created=new Set(f.calls.filter(c=>c[0]==='create').map(c=>c[1]));
 for(const [action,uid]of f.calls)if(!['create','close'].includes(action)){assert.ok(created.has(uid));assert.ok(uid.startsWith('verity-validation-'));}
 assert.equal(/private-|opaque-|verity-validation-/.test(JSON.stringify(result)),false);
});
test('protocol failure still cleans both owned users and suppresses raw error details',async()=>{
 const f=fake({authorizeFails:true});const result=await validation.protocol(f.adapter,{clock:f.clock,sleep:f.sleep});
 assert.equal(result.status,'failed');assert.equal(result.failedStage,'anonymous');assert.equal(result.cleanup,'completed');assert.equal(f.users.size,0);
 assert.equal(JSON.stringify(result).includes('private'),false);
});
test('a creation response failure cleans only an identity carrying this invocation marker',async()=>{
 const f=fake({creationUncertain:true});const result=await validation.protocol(f.adapter,{clock:f.clock,sleep:f.sleep});
 assert.equal(result.status,'failed');assert.equal(result.cleanup,'completed');assert.equal(f.users.size,0);
 const other=fake({creationUncertain:true});const original=other.adapter.getUser;
 other.adapter.getUser=async uid=>({...await original(uid),displayName:'unrelated-user'});
 const refused=await validation.protocol(other.adapter,{clock:other.clock,sleep:other.sleep});
 assert.equal(refused.cleanup,'failed');assert.equal(other.calls.some(c=>c[0]==='delete'),false);
});
test('cleanup and app disposal errors fail the result and never expose SDK messages',async()=>{
 for(const options of [{cleanupFails:true},{closeFails:true}]){
  const f=fake(options);const result=await validation.protocol(f.adapter,{clock:f.clock,sleep:f.sleep});
  assert.equal(result.status,'failed');assert.equal(result.cleanup,'failed');assert.equal(JSON.stringify(result).includes('private'),false);
 }
});
test('graceful cancellation stops the protocol and still removes created users',async()=>{
 const f=fake(),controller=new AbortController(),create=f.adapter.createUser;
 f.adapter.createUser=async(...args)=>{const user=await create(...args);controller.abort();return user;};
 const result=await validation.protocol(f.adapter,{clock:f.clock,sleep:f.sleep,signal:controller.signal});
 assert.equal(result.status,'failed');assert.equal(result.cleanup,'completed');assert.equal(f.users.size,0);
});
test('middleware invocation adapter handles async factories without opening HTTP listeners',async()=>{
 const result=await validation.middlewareStatus(async(req,res)=>{assert.equal(req.get('authorization'),'Bearer fixture');res.setHeader('Cache-Control','no-store');res.status(403).json({});},'fixture');
 assert.deepEqual(result,{status:403,cacheControl:'no-store'});
 const allowed=await validation.middlewareStatus((_req,res,next)=>{res.setHeader('Cache-Control','no-store');next();},'fixture');
 assert.equal(allowed.status,200);
});

test('check refuses a fully populated but wrong project without displaying values',async()=>{
 const output=[];const code=await validation.main(['check'],{env:{...valid(),FIREBASE_STAGING_EXPECTED_PROJECT_ID:'wrong-project'},write:value=>output.push(value)});
 assert.equal(code,1);assert.deepEqual(JSON.parse(output[0]),{configured:false,missingVariables:[],refused:true});assert.equal(output[0].includes('wrong-project'),false);
});
test('real SDKs and TypeScript middleware factories load offline with an in-memory RSA key',async()=>{
 const {generateKeyPairSync}=require('node:crypto');
 const originalEnv={...process.env},originalFetch=globalThis.fetch,originalHttp={};let attempts=0,adapter;
 const blocked=()=>{attempts++;throw Error('Network forbidden during offline adapter check');};
 globalThis.fetch=blocked;
 for(const name of ['node:http','node:https']){const module=require(name);originalHttp[name]={request:module.request,get:module.get};module.request=blocked;module.get=blocked;}
 try {
  const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
  adapter=await validation.realAdapter({...validation.configuration(valid()),privateKey});
  for(const middleware of adapter.middlewares){assert.deepEqual(await middleware.authorize(undefined),{status:401,cacheControl:'no-store'});}
  assert.equal(attempts,0);
 } finally {
  if(adapter)await adapter.close();globalThis.fetch=originalFetch;
  for(const name of ['node:http','node:https'])Object.assign(require(name),originalHttp[name]);
  for(const key of Object.keys(process.env))if(!(key in originalEnv))delete process.env[key];Object.assign(process.env,originalEnv);
 }
});

test('cloud failures report only allowlisted error codes and never provider messages or arbitrary codes',async()=>{
 for(const code of ['auth/configuration-not-found','private-credential-value']) {
  const f=fake();f.adapter.createUser=async()=>{throw Object.assign(Error('private-credential-message'),{code});};
  const result=await validation.protocol(f.adapter,{clock:f.clock,sleep:f.sleep});
  assert.equal(result.failedStage,'create-users');
  assert.equal(result.failedErrorCode,code==='auth/configuration-not-found'?code:'unclassified');
  assert.equal(result.cleanup,'completed');assert.equal(JSON.stringify(result).includes('private-credential'),false);
 }
});

test('custom-token sign-in accepts the documented response without localId only after signed identity verification',async()=>{
 const calls=[];const auth={verifyIdToken:async(token,revoked)=>{calls.push({token,revoked});return {uid:'fixture-reader'};}};
 assert.equal(await validation.verifiedSignInToken(auth,'fixture-reader',{idToken:'opaque-token',refreshToken:'not-returned',expiresIn:'3600'}),'opaque-token');
 assert.deepEqual(calls,[{token:'opaque-token',revoked:true}]);
});
test('sign-in rejects missing tokens, inconsistent response identifiers and a token belonging to another identity',async()=>{
 const auth={verifyIdToken:async()=>({uid:'another-reader'})};
 for(const body of [{},{idToken:''},{idToken:'opaque',localId:'another-reader'},{idToken:'opaque'}])
  await assert.rejects(validation.verifiedSignInToken(auth,'fixture-reader',body),{code:'auth/sign-in-response-invalid'});
});
