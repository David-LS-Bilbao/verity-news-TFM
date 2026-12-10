// Restore checks use own temporary containers with no published database ports.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process'),{promisify}=require('node:util');
const execFile=promisify(cp.execFile),backup=require('./backup.cjs'),settings=require('./settings.cjs');
const targets=()=>backup.TARGETS.filter(t=>t.project==='verity-v2-local');
async function command(args){return require('./docker.cjs').command(args);}
async function verifyManifestUnlocked(manifestFile,env=process.env){
 const checked=await backup.verifyFiles(manifestFile),created=[],restored=[],volumes=[];
 try{
  for(const kind of ['verity','mba']){
   const t=backup.TARGETS.find(x=>x.project==='verity-v2-backup-check'&&x.module===kind);
   const existing=await command(['ps','-a','--filter','name=^/'+t.container+'$','--format','{{.ID}}']);if(existing)throw Error('Existing restore-check container refused');
   const image=kind==='verity'?'pgvector/pgvector:pg16':'postgres:16-alpine';
   const volume='verity-v2-backup-check-'+kind+'-data';
   if(await command(['volume','ls','--filter','name=^'+volume+'$','--format','{{.Name}}']))throw Error('Existing verification volume refused');
   await command(['volume','create','--label','com.docker.compose.project='+t.project,'--label','com.verity.profile='+settings.PROFILE,volume]);volumes.push(volume);
   await command(['run','-d','--pull','never','--name',t.container,'--label','com.docker.compose.project='+t.project,'--label','com.verity.profile='+settings.PROFILE,'--mount','type=volume,source='+volume+',target=/var/lib/postgresql/data','-e','POSTGRES_USER='+t.user,'-e','POSTGRES_DB='+t.database,'-e','POSTGRES_PASSWORD='+crypto.randomBytes(32).toString('hex'),image]);created.push(t);
   let ready=false;for(let i=0;i<80;i++){try{await command(['exec',t.container,'pg_isready','-h','127.0.0.1','-U',t.user,'-d',t.database]);ready=true;break;}catch{await new Promise(r=>setTimeout(r,250));}}
   if(!ready)throw Error('Restore check did not become ready');
   const info=checked.manifest||checked;await backup.restoreEmpty(t,path.join(path.dirname(manifestFile),info.files[kind].file));restored.push(t);
  }
  return await backup.markVerified(manifestFile,restored);
 }finally{for(const t of created.reverse()){await backup.assertOwned(t);await command(['rm','-f',t.container]);}for(const volume of volumes.reverse()){const labels=JSON.parse(await command(['volume','inspect','--format','{{json .Labels}}',volume]));if(labels['com.docker.compose.project']!=='verity-v2-backup-check'||labels['com.verity.profile']!==settings.PROFILE)throw Error('Verification volume ownership changed');await command(['volume','rm',volume]);}}
}
async function takeBackupUnlocked(env=process.env,{kind='daily',pinned=false}={},deps={}){
 const location=(deps.paths||settings.paths)(env),maintenance=path.join(location.root,'maintenance.json');
 const operations=deps.operations||require('./operations.cjs'),policy=operations.readPolicy(env);
 const measured=await operations.measure(env);
 const targetSpace=measured.filesystems.find(x=>x.name==='backup-storage');
 const total=measured.databases.verity.bytes+measured.databases.mba.bytes;
 const verifySpace=measured.filesystems.find(x=>x.name==='profile-state');
 if(!targetSpace||!verifySpace||targetSpace.freeBytes<Math.ceil(total*1.25)+policy.minFreeBytes||verifySpace.freeBytes<Math.ceil(total*1.25)+policy.minFreeBytes)throw Error('Insufficient backup or restore verification headroom');
 if(fs.existsSync(maintenance))throw Error('Another local maintenance operation is active');
 fs.writeFileSync(maintenance,JSON.stringify({profile:settings.PROFILE,pid:process.pid,kind:'backup'})+'\n',{flag:'wx',mode:0o600});let created;
 try{
  created=await (deps.withWriter||require('./locks.cjs').withWriter)('backup',()=> (deps.createBackup||backup.createBackup)({targets:targets(),directory:location.backups,kind,pinned}),env);
 }finally{if(fs.existsSync(maintenance)&&JSON.parse(fs.readFileSync(maintenance)).pid===process.pid)fs.unlinkSync(maintenance);}
 await (deps.verifyManifest||verifyManifestUnlocked)(created.manifestFile,env);
 await (deps.rotate||backup.rotate)(location.backups,{daily:policy.dailyCopies,weekly:policy.weeklyCopies});
 const result={backupId:created.id,manifestFile:created.manifestFile,verified:true,createdAt:new Date().toISOString()};
 const last=path.join(location.root,kind==='weekly'?'backup-weekly-last.json':'backup-last.json');const temporary=last+'.tmp-'+process.pid;fs.writeFileSync(temporary,JSON.stringify(result)+'\n',{mode:0o600});fs.renameSync(temporary,last);
 return result;
}
async function verifyManifest(manifestFile,env=process.env){
 return require('./operation-lock.cjs').withBackupOperation(()=>verifyManifestUnlocked(manifestFile,env),env);
}
async function takeBackup(env=process.env,options={},deps={}){
 return (deps.withOperation||require('./operation-lock.cjs').withBackupOperation)(()=>takeBackupUnlocked(env,options,deps),env);
}
module.exports={targets,command,verifyManifest,takeBackup};
