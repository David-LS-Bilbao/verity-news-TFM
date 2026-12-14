// Privileged Windows staging procedure, never an HTTP route. Preparing it does not authorize a live grant.
'use strict';
const {createHash}=require('node:crypto'),{isDeepStrictEqual}=require('node:util');
const PROJECT='verity-news-staging-768c7',ACTOR='privileged-owner-bootstrap';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const digest=value=>createHash('sha256').update(value).digest('hex');
function refused(code){const error=new Error(code);error.code=code;return error;}
function plan(){return{version:'verity-local-first-owner/v1',defaultConnects:false,projectId:PROJECT,profile:'verity-local-persistent/v1',commands:['plan','inspect --email EMAIL','grant --email EMAIL --reason REASON --idempotency-key UUID --apply --approved-first-owner'],firstOwnerOnly:true,createsAccounts:false,changesPlan:false,paidAiCalls:0,requires:'separate explicit approval after reviewing inspect; active persistent V2 profile; enabled verified personal administrator'};}
function normalizedEmail(value){if(typeof value!=='string'||value.length>254||value!==value.trim()||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value))throw refused('VALIDATION_ERROR');return value.toLowerCase();}
function parse(args){
 if(!Array.isArray(args))throw refused('VALIDATION_ERROR');
 if(!args.length||(args.length===1&&args[0]==='plan'))return{operation:'plan'};
 const operation=args[0];if(!['inspect','grant'].includes(operation))throw refused('VALIDATION_ERROR');
 const flags={};for(let index=1;index<args.length;index++){const key=args[index];if(!['--email','--reason','--idempotency-key','--apply','--approved-first-owner'].includes(key)||Object.hasOwn(flags,key))throw refused('VALIDATION_ERROR');if(['--apply','--approved-first-owner'].includes(key)){flags[key]=true;continue;}const value=args[++index];if(typeof value!=='string'||value.startsWith('--'))throw refused('VALIDATION_ERROR');flags[key]=value;}
 const email=normalizedEmail(flags['--email']);
 if(operation==='inspect'){if(Object.keys(flags).some(key=>key!=='--email'))throw refused('VALIDATION_ERROR');return{operation,email};}
 const reason=flags['--reason'],idempotencyKey=flags['--idempotency-key'];
 if(flags['--apply']!==true||flags['--approved-first-owner']!==true)throw refused('EXPLICIT_APPROVAL_REQUIRED');
 if(typeof reason!=='string'||reason!==reason.trim()||reason.length<10||reason.length>500||/[\u0000-\u001f\u007f]/.test(reason)||typeof idempotencyKey!=='string'||!uuid.test(idempotencyKey))throw refused('VALIDATION_ERROR');
 return{operation,email,reason,idempotencyKey,apply:true,approvedFirstOwner:true};
}
function eligible(account,email){return!!account&&typeof account.uid==='string'&&account.uid.length>0&&account.uid.length<=128&&!/[\u0000-\u001f\u007f]/.test(account.uid)&&!/^((?:verity-)?(?:validation|uat|test)-)/i.test(account.uid)&&typeof account.email==='string'&&account.email.toLowerCase()===email&&!email.endsWith('.invalid')&&account.emailVerified===true&&account.disabled===false&&account.customClaims?.admin===true;}
const ownerShaped=account=>account?.customClaims?.owner!==undefined&&account.customClaims.owner!==false;
async function loadAccount(identity,email){const found=await identity.getUserByEmail(email);if(!found||typeof found.uid!=='string')throw refused('IDENTITY_UNAVAILABLE');const current=await identity.getUser(found.uid);if(current?.uid!==found.uid||!eligible(current,email))throw refused('ACCOUNT_NOT_ELIGIBLE');return current;}
async function noOwner(identity){
 let token,count=0,pages=0;const seen=new Set();
 for(;;){if(++pages>10)throw refused('OWNERSHIP_SCAN_LIMIT');const page=await identity.listUsers(1000,token);if(!page||!Array.isArray(page.users)||page.users.length>1000||page.users.some(user=>!user||typeof user.uid!=='string'))throw refused('IDENTITY_UNAVAILABLE');count+=page.users.length;if(count>10000)throw refused('OWNERSHIP_SCAN_LIMIT');if(page.users.some(ownerShaped))throw refused('OWNER_ALREADY_EXISTS');if(page.pageToken===undefined)return;const next=page.pageToken;if(typeof next!=='string'||!next||next.length>4096||seen.has(next))throw refused('IDENTITY_UNAVAILABLE');if(count>=10000)throw refused('OWNERSHIP_SCAN_LIMIT');seen.add(next);token=next;}
}
function makeSnapshot(profile,account,now){const path=require('node:path'),{createRequire}=require('node:module'),root=path.resolve(__dirname,'../..'),req=createRequire(path.join(root,'backend/package.json'));if(!require.extensions['.ts'])req('ts-node').register({project:path.join(root,'backend/tsconfig.json')});const {snapshot}=req(path.join(root,'backend/src/application/admin/admin-access.policy.ts')),{inspectAuthority}=require('../admin/permissions.cjs');return snapshot(profile,account,inspectAuthority({...account.customClaims,uid:account.uid},account,now.getTime()).capabilities,now);}
async function externalOnce(call,milliseconds){let timer;try{return await Promise.race([call(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(refused('PROVIDER_TIMEOUT')),milliseconds);})]);}finally{clearTimeout(timer);}}
function summary(operation,account,replay){return{version:'verity-local-first-owner/v1',projectId:PROJECT,status:operation.status,operationId:operation.id,accountDigest:digest(account.uid),ownerVerified:account.customClaims?.admin===true&&account.customClaims?.owner===true,replay,changed:!replay&&operation.status==='COMPLETED',paidAiCalls:0};}
/** Test fixtures inject memory-only ports; production uses the same durable coordinator as the web API. */
async function operate(dependencies,input){
 if(input?.operation==='plan')return plan();
 if(!input||!['inspect','grant'].includes(input.operation))throw refused('VALIDATION_ERROR');
 const email=normalizedEmail(input.email);if(input.operation==='grant'&&(input.apply!==true||input.approvedFirstOwner!==true))throw refused('EXPLICIT_APPROVAL_REQUIRED');
 if(input.operation==='grant')parse(['grant','--email',email,'--reason',input.reason,'--idempotency-key',input.idempotencyKey,'--apply','--approved-first-owner']);
 const {store,identity}=dependencies,clock=dependencies.now||(()=>new Date()),snapshot=dependencies.snapshot||makeSnapshot;
 if(input.operation==='inspect'){const account=await loadAccount(identity,email),profile=await store.getProfile(account.uid);return{version:'verity-local-first-owner/v1',projectId:PROJECT,accountDigest:digest(account.uid),eligible:!!profile,verifiedEmail:true,admin:true,owner:account.customClaims?.owner===true,coordinatorReady:await store.isReady(),changes:false,paidAiCalls:0};}
 const hash=digest(JSON.stringify({operation:'first-owner',email,reason:input.reason}));
 return store.coordinated(async session=>{
  const account=await loadAccount(identity,email),previous=await session.findOperation(ACTOR,input.idempotencyKey);
  if(previous){if(previous.payloadHash!==hash||previous.targetUid!==account.uid||previous.action!=='administration')throw refused('IDEMPOTENCY_CONFLICT');if(previous.status!=='COMPLETED'||account.customClaims?.owner!==true)throw refused('RECONCILIATION_REQUIRED');return summary(previous,account,true);}
  if(await session.barrier())throw refused('COORDINATION_UNAVAILABLE');
  if(ownerShaped(account))throw refused('OWNER_ALREADY_EXISTS');
  await noOwner(identity);
  const profile=await session.getProfile(account.uid);if(!profile)throw refused('PROFILE_REQUIRED');
  const claims={...account.customClaims,admin:true,owner:true};if(Buffer.byteLength(JSON.stringify(claims),'utf8')>1000)throw refused('CLAIMS_TOO_LARGE');
  const before=snapshot(profile,account,clock());
  const operation=await session.beginIntent({actorUid:ACTOR,targetUid:account.uid,action:'administration',reason:input.reason,payloadHash:hash,idempotencyKey:input.idempotencyKey,before});
  let observed=null;
  try{await session.checkpoint(operation.id);await externalOnce(()=>identity.setCustomUserClaims(account.uid,claims),dependencies.timeoutMs??10000);observed=await identity.getUser(account.uid);if(!eligible(observed,email)||observed.uid!==account.uid||!isDeepStrictEqual(observed.customClaims,claims))throw refused('READBACK_MISMATCH');await session.checkpoint(operation.id);const completed=await session.complete(operation.id,snapshot(profile,observed,clock()));return summary(completed,observed,false);}
  catch{let after=null;try{if(observed?.uid===account.uid)after=snapshot(profile,observed,clock());}catch{}const uncertain=await session.uncertain(operation.id,'RECONCILIATION_REQUIRED','OWNER_BOOTSTRAP_UNCERTAIN',after);return summary(uncertain,observed?.uid===account.uid?observed:account,false);}
 });
}
/** Reads protected configuration only through the established current-user DPAPI module; never logs values. */
async function localEnvironment(env=process.env,dependencies={}){
 const configured=dependencies.configured||require('./local-readiness.cjs').configured,settings=dependencies.settings||require('../local/settings.cjs'),privacy=dependencies.privacy||require('../local/private.cjs');
 const firebase=configured(env);if(firebase.projectId!==PROJECT)throw refused('PROJECT_REFUSED');
 const paths=settings.paths(env),readSession=dependencies.readSession||(()=>JSON.parse(require('node:fs').readFileSync(paths.session,'utf8'))),publicState=readSession();
 const state=settings.session(publicState.session,{env}),manager=dependencies.isManager||require('../local/process-owner.cjs').isManager;
 if(state.profile!==settings.PROFILE||state.project!==settings.PROJECT||state.ready!==true||!await manager(state.pid))throw refused('LOCAL_PROFILE_NOT_ACTIVE');
 const config=privacy.read(paths.privateFile);if(config.profile!==settings.PROFILE||config.migrationComplete!==true)throw refused('LOCAL_PROFILE_REFUSED');
 const urls=settings.urls(config),databaseUrl=settings.requireLocalDatabase('verity',{...env,VERITY_LOCAL_PERSISTENT:'true',DATABASE_URL:urls.verity,DIRECT_URL:urls.verity,DATABASE_URL_UNPOOLED:urls.verity});
 return{firebase,databaseUrl};
}
async function runtime(configuration){
 const path=require('node:path'),{createRequire}=require('node:module'),root=path.resolve(__dirname,'../..'),req=createRequire(path.join(root,'backend/package.json'));
 req('ts-node').register({project:path.join(root,'backend/tsconfig.json')});
 const {PgAdminAccessStore}=req(path.join(root,'backend/src/infrastructure/admin/admin-access.store.ts')),{Pool}=req('pg'),{initializeApp,cert,deleteApp}=req('firebase-admin/app'),{getAuth}=req('firebase-admin/auth');
 const pool=new Pool({connectionString:configuration.databaseUrl,max:1,connectionTimeoutMillis:10000,allowExitOnIdle:true});pool.on('error',()=>{});let app;
 try{app=initializeApp({credential:cert({projectId:configuration.firebase.projectId,clientEmail:configuration.firebase.clientEmail,privateKey:configuration.firebase.privateKey})},'verity-local-first-owner');return{store:new PgAdminAccessStore(pool),identity:getAuth(app),close:async()=>{await Promise.allSettled([pool.end(),deleteApp(app)]);}};}
 catch(error){await pool.end();throw error;}
}
async function main(args,dependencies={}){const input=parse(args),write=dependencies.write||console.log;if(input.operation==='plan'){write(JSON.stringify(plan()));return;}const config=await(dependencies.localEnvironment||localEnvironment)(dependencies.env||process.env),client=await(dependencies.runtime||runtime)(config);try{const result=await operate(client,input);write(JSON.stringify(result));if(result.status&&result.status!=='COMPLETED')throw refused('RECONCILIATION_REQUIRED');}finally{await client.close();}}
module.exports={PROJECT,ACTOR,plan,parse,eligible,ownerShaped,operate,localEnvironment,main};
if(require.main===module)main(process.argv.slice(2)).catch(()=>{console.error('First-owner procedure refused or uncertain; inspect the durable operation before any further action. No account or credential values logged.');process.exitCode=1;});
