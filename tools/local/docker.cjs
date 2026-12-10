// Every local mutation is pinned to the inspected local Linux Docker endpoint.
'use strict';
const ci=require('../ci/integration.cjs'),{safeEnvironment}=require('./backup.cjs');
function isLocal(endpoint){return /^(?:unix:\/\/\/[^\r\n]+|npipe:\/\/\/\/\.\/pipe\/[^\r\n]+)$/.test(endpoint);}
async function command(args,{env=safeEnvironment(),timeout=180000,execute=ci.execute}={}){
 const clean={...safeEnvironment(env)};
 for(const name of ['VERITY_LOCAL_DB_PASSWORD','MBA_LOCAL_DB_PASSWORD'])if(typeof env[name]==='string')clean[name]=env[name];
 const endpoint=await execute('docker',['context','inspect','--format','{{.Endpoints.docker.Host}}'],{env:clean,capture:true,timeout:15000});
 if(!isLocal(endpoint))throw Error('Local Docker endpoint required');
 if(await execute('docker',['--host',endpoint,'info','--format','{{.OSType}}'],{env:clean,capture:true,timeout:15000})!=='linux')throw Error('Local Linux Docker required');
 try{return await execute('docker',['--host',endpoint,...args],{env:clean,capture:true,timeout});}catch{throw Error('Owned local Docker operation failed; private output omitted');}
}
async function assertPersistentData(run=command){
 for(const kind of ['verity','mba']){
  const container='verity-v2-local-'+kind+'-db-1',volume='verity-v2-local-'+kind+'-data';
  const mounts=JSON.parse(await run(['inspect','--format','{{json .Mounts}}',container]));
  const mounted=mounts.find(item=>item.Destination==='/var/lib/postgresql/data');
  if(!mounted||mounted.Type!=='volume'||mounted.Name!==volume||mounted.RW!==true)throw Error('Persistent data volume identity mismatch');
  const labels=JSON.parse(await run(['volume','inspect','--format','{{json .Labels}}',volume]));
  if(labels['com.verity.profile']!=='verity-local-persistent/v1'||labels['com.verity.owner']!=='verity-v2-local'||labels['com.verity.persistent']!=='true')throw Error('Persistent volume ownership mismatch');
 }
 return true;
}
module.exports={isLocal,command,assertPersistentData};
