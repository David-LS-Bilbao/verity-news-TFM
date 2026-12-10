// Explicit staging preparation. No credentials or raw provider configuration leave this module.
'use strict';
const path=require('node:path'),{createRequire}=require('node:module');
const {configuration}=require('./validate.cjs');
const PROJECT='verity-news-staging-768c7';
function configured(env=process.env){const c=configuration(env);if(c.projectId!==PROJECT)throw Error('Explicit V2 staging project required');return c;}
function plan(){return{projectId:PROJECT,defaultConnects:false,commands:['check','inspect','prepare-local'],changes:['add localhost and 127.0.0.1 without removing existing domains','new passwords minimum 12 characters; preserve stricter constraints','email enumeration protection'],excludes:['Google OAuth client creation','personal admin assignment','production','deployment','AI calls']};}
function desired(current){
 if(!Array.isArray(current.authorizedDomains)||current.authorizedDomains.some(x=>typeof x!=='string'))throw Error('Authorized domains unavailable');
 const prior=current.passwordPolicyConfig||{},options=prior.passwordPolicyVersions?.[0]?.customStrengthOptions||{};
 return{authorizedDomains:[...new Set([...current.authorizedDomains,'localhost','127.0.0.1'])],
  passwordPolicyConfig:{passwordPolicyEnforcementState:'ENFORCE',forceUpgradeOnSignin:prior.forceUpgradeOnSignin===true,
   passwordPolicyVersions:[{customStrengthOptions:{...options,minPasswordLength:Math.max(options.minPasswordLength||6,12)}}]},
  emailPrivacyConfig:{enableImprovedEmailPrivacy:true}};
}
function summarize(project,google){
 const p=project.body,policy=p.passwordPolicyConfig,options=policy?.passwordPolicyVersions?.[0]?.customStrengthOptions;
 return{version:'verity-firebase-local-readiness/v1',checkedAt:new Date().toISOString(),projectId:PROJECT,
  emailPasswordEnabled:p.signIn?.email?.enabled===true&&p.signIn?.email?.passwordRequired===true,
  googleReadStatus:google.status,googleEnabled:google.status===200?google.body.enabled===true:google.status===404?false:null,
  googleClientConfigured:google.status===200?!!google.body.clientId:google.status===404?false:null,
  authorizedDomains:p.authorizedDomains||[],emailEnumerationProtection:p.emailPrivacyConfig?.enableImprovedEmailPrivacy===true,
  passwordPolicy:{enforcement:policy?.passwordPolicyEnforcementState||'OFF',minimumLength:options?.minPasswordLength||6,forceUpgradeOnSignin:policy?.forceUpgradeOnSignin===true},
  multiFactorState:p.mfa?.state||'DISABLED',paidAiCalls:0};
}
async function client(env=process.env,dependencies={}){
 const config=configured(env),req=createRequire(path.resolve(__dirname,'../../backend/package.json'));
 const credential=(dependencies.credential||(()=>req('firebase-admin/app').cert({projectId:config.projectId,clientEmail:config.clientEmail,privateKey:config.privateKey})))();
 const access=await credential.getAccessToken(),fetcher=dependencies.fetch||fetch;
 return async(endpoint,method='GET',body)=>{
  const r=await fetcher('https://identitytoolkit.googleapis.com/admin/v2/projects/'+PROJECT+'/'+endpoint,{method,headers:{authorization:'Bearer '+access.access_token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(20000)});
  return{status:r.status,body:r.ok?await r.json():null};
 };
}
async function inspect(env=process.env,d={}){const request=await client(env,d),project=await request('config');if(project.status!==200)throw Error('Project configuration unavailable');const google=await request('defaultSupportedIdpConfigs/google.com');return summarize(project,google);}
async function prepare(env=process.env,d={}){
 const request=await client(env,d),before=await request('config');if(before.status!==200)throw Error('Project configuration unavailable');
 const changes=desired(before.body),mask='authorizedDomains,passwordPolicyConfig.passwordPolicyEnforcementState,passwordPolicyConfig.forceUpgradeOnSignin,passwordPolicyConfig.passwordPolicyVersions,emailPrivacyConfig.enableImprovedEmailPrivacy';
 const patched=await request('config?updateMask='+encodeURIComponent(mask),'PATCH',changes);if(patched.status!==200)throw Error('Staging preparation failed');
 const after=await request('config');if(after.status!==200)throw Error('Preparation readback unavailable');const google=await request('defaultSupportedIdpConfigs/google.com'),result=summarize(after,google);
 if(!changes.authorizedDomains.every(x=>result.authorizedDomains.includes(x))||result.passwordPolicy.enforcement!=='ENFORCE'||result.passwordPolicy.minimumLength<12||!result.emailEnumerationProtection)throw Error('Staging preparation verification failed');
 return{...result,preparationVerified:true};
}
async function main(args,d={}){const output=d.output||console.log,env=d.env||process.env;if(!args.length||(args.length===1&&args[0]==='plan')){output(JSON.stringify(plan()));return;}
 if(args.length!==1)throw Error('Use plan, check, inspect or prepare-local');if(args[0]==='check'){configured(env);output(JSON.stringify({configured:true,connects:false,projectId:PROJECT}));return;}
 if(!['inspect','prepare-local'].includes(args[0]))throw Error('Unknown command');output(JSON.stringify(await(args[0]==='inspect'?inspect(env,d):prepare(env,d))));}
module.exports={PROJECT,configured,plan,desired,summarize,inspect,prepare,main};
if(require.main===module)main(process.argv.slice(2)).catch(()=>{console.error('Firebase local preparation refused or failed; no private values logged.');process.exitCode=1;});
