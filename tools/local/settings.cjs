// Pure configuration and explicit ownership checks for the persistent local profile.
// This module never imports a database client, dotenv or a network transport.
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const windows=path.win32;
const PROFILE='verity-local-persistent/v1';
const PROJECT='verity-v2-local';
const REPOSITORY=windows.resolve(__dirname,'../..');
const TARGETS=Object.freeze({
 verity:Object.freeze({database:'verity_news_v2_local',user:'verity_v2_local',port:'55434',container:'verity-v2-local-verity-db-1'}),
 mba:Object.freeze({database:'media_bias_atlas_v2_local',user:'mba_v2_local',port:'55435',container:'verity-v2-local-mba-db-1'}),
});
function isWithin(candidate,parent){
 const relative=windows.relative(parent.toLowerCase(),candidate.toLowerCase());
 return relative===''||(!relative.startsWith('..'+windows.sep)&&relative!=='..'&&!windows.isAbsolute(relative));
}
function localDirectory(raw,label){
 const driveAbsolute=typeof raw==='string'&&/^[a-z]:/i.test(raw)&&(raw[2]===windows.sep||raw[2]==='/');
 if(!driveAbsolute||raw!==raw.trim()||Array.from(raw).some(char=>char.charCodeAt(0)<32))throw Error('Absolute local '+label+' directory required');
 const parts=raw.split('/').join(windows.sep).split(windows.sep);
 if(parts.includes('..')||parts.includes('.')||parts.some(part=>/^onedrive(?: +- +.*)?$/i.test(part)))throw Error('Unsafe '+label+' directory');
 let result=windows.normalize(raw);
 if(result===windows.parse(result).root||isWithin(result,REPOSITORY)||isWithin(REPOSITORY,result))throw Error('Dedicated '+label+' directory outside repository required');
 while(result.endsWith(windows.sep)||result.endsWith('/'))result=result.slice(0,-1);
 return result;
}
function paths(env=process.env){
 const appData=localDirectory(env.LOCALAPPDATA,'application data');
 const root=localDirectory(windows.join(appData,'VerityNewsV2'),'profile');
 const defaultBackups=windows.join('D:'+windows.sep,'VerityNewsV2-Local','backups');
 const backups=localDirectory(env.VERITY_LOCAL_BACKUP_DIR===undefined?defaultBackups:env.VERITY_LOCAL_BACKUP_DIR,'backup');
 if(isWithin(backups,root)||isWithin(root,backups))throw Error('Backup directory must be separate from profile state');
 return Object.freeze({root,session:windows.join(root,'session.json'),privateFile:windows.join(root,'private.json'),
  backups,status:windows.join(root,'storage-status.json'),owned:windows.join(root,'owned')});
}
function target(kind){
 if(!Object.hasOwn(TARGETS,kind))throw Error('Unknown persistent local database');
 return TARGETS[kind];
}
function requireLocalDatabase(kind,env=process.env){
 const expected=target(kind);
 if(env.VERITY_LOCAL_PERSISTENT!=='true'||env.INTEGRATION_DATABASE_DISPOSABLE!==undefined||
    env.VERITY_TEST_DATABASE_URL!==undefined||env.MBA_TEST_DATABASE_URL!==undefined)throw Error('Persistent local profile cannot use integration flags or targets');
 const raw=env.DATABASE_URL;
 if(typeof raw!=='string'||raw!==raw.trim()||!raw||Array.from(raw).some(char=>char.charCodeAt(0)<=32))throw Error('Explicit persistent local database URL required');
 let url;try{url=new URL(raw);}catch{throw Error('Invalid persistent local database URL');}
 const query=[...url.searchParams];
 if(!['postgres:','postgresql:'].includes(url.protocol)||url.hostname!=='127.0.0.1'||url.port!==expected.port||
    url.pathname!=='/'+expected.database||url.username!==expected.user||!url.password||url.hash||
    query.length>1||query.some(([key,value])=>key!=='schema'||value!=='public'))throw Error('Persistent database must use its exact dedicated loopback target');
 for(const name of ['DIRECT_URL','DATABASE_URL_UNPOOLED'])if(env[name]!==undefined&&env[name]!==raw)throw Error('Conflicting persistent local database URL');
 return raw;
}
function urls(config){
 if(!config||typeof config!=='object')throw Error('Private local database configuration required');
 const result={};
 for(const kind of Object.keys(TARGETS)){
  const entry=target(kind),password=config.databases?.[kind]?.password;
  if(typeof password!=='string'||!/^[a-f0-9]{64}$/i.test(password))throw Error('Private local database password must be a generated 256-bit value');
  result[kind]='postgresql://'+entry.user+':'+password+'@127.0.0.1:'+entry.port+'/'+entry.database+'?schema=public';
 }
 return Object.freeze(result);
}
function session(expected,{env=process.env,read=fs.readFileSync,alive=(pid,signal)=>process.kill(pid,signal),ready=true}={}){
 if(typeof expected!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(expected))throw Error('Explicit local session UUID required');
 const location=paths(env);
 const state=JSON.parse(read(location.session,'utf8'));
 if(!state||state.profile!==PROFILE||state.project!==PROJECT||state.session!==expected||
    read(location.owned,'utf8')!==expected||!Number.isSafeInteger(state.pid)||state.pid<=0||typeof state.ready!=='boolean')throw Error('Owned persistent local session required');
 alive(state.pid,0);
 if(ready&&state.ready!==true)throw Object.assign(Error('Persistent local session is not ready'),{code:'LOCAL_NOT_READY'});
 return state;
}
module.exports={PROFILE,PROJECT,TARGETS,paths,requireLocalDatabase,urls,session};
