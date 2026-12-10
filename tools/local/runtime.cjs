// Persistent local profile, kept separate from disposable CI destinations.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const settings=require('./settings.cjs'),{environment}=require('../ci/checks.cjs');
function isPersistent(env=process.env){return env.VERITY_LOCAL_PERSISTENT==='true';}
function session(expected,env=process.env,options={}){return settings.session(expected,{...options,env});}
function workerEnvironment(inherited,expected){
 if(!isPersistent(inherited)||inherited.VERITY_UAT_OFFLINE_AI!=='true'||inherited.VERITY_UAT_LIVE_RSS!=='true'||inherited.VERITY_AI_ENABLED!=='false')throw Error('Explicit persistent RSS profile required');
 const url=settings.requireLocalDatabase('verity',inherited);
 return{...environment('unit',inherited),DATABASE_URL:url,DIRECT_URL:url,DATABASE_URL_UNPOOLED:url,
  VERITY_LOCAL_PERSISTENT:'true',VERITY_UAT_SESSION:expected,VERITY_UAT_LIVE_RSS:'true',VERITY_UAT_OFFLINE_AI:'true',VERITY_SEMANTIC_MODE:'off',
  VERITY_AI_ENABLED:'false',VERITY_BACKGROUND_JOBS_ENABLED:'false',BIAS_AI_PROVIDER:'disabled',VERITY_LOCAL_BACKUP_DIR:settings.paths(inherited).backups};
}
function environments(inherited,config,publicValues,secret,privateConfig,sessionId){
 const env=require('../ci/ecosystem.cjs').environments(inherited,config,publicValues,secret),urls=settings.urls(privateConfig);
 for(const kind of ['verity','mba']){
  for(const name of ['INTEGRATION_DATABASE_DISPOSABLE','VERITY_TEST_DATABASE_URL','MBA_TEST_DATABASE_URL'])delete env[kind][name];
  Object.assign(env[kind],{DATABASE_URL:urls[kind],DIRECT_URL:urls[kind],DATABASE_URL_UNPOOLED:urls[kind],VERITY_LOCAL_PERSISTENT:'true',VERITY_UAT_SESSION:sessionId,VERITY_UAT_OFFLINE_AI:'true',VERITY_SEMANTIC_MODE:'off',VERITY_LOCAL_BACKUP_DIR:settings.paths(inherited).backups});
 }
 Object.assign(env.verity,{VERITY_UAT_LIVE_RSS:'true'});Object.assign(env.front,{VERITY_LOCAL_PERSISTENT:'true'});return env;
}
function maintenanceActive(env=process.env){return fs.existsSync(path.join(settings.paths(env).root,'maintenance.json'));}
module.exports={isPersistent,session,workerEnvironment,environments,maintenanceActive};
