// Owned local PostgreSQL backups. Importing this module never connects or changes data.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process');
const {pipeline}=require('node:stream/promises');
const {promisify}=require('node:util');
const execFile=promisify(cp.execFile);
const VERSION='verity-local-backup/v1';
const TARGETS=Object.freeze([
 {module:'verity',project:'verity-v2-uat',container:'verity-v2-uat-verity-test-db-1',user:'verity_integration',database:'verity_news_integration_test'},
 {module:'mba',project:'verity-v2-uat',container:'verity-v2-uat-mba-test-db-1',user:'mba_integration',database:'media_bias_atlas_integration_test'},
 {module:'verity',project:'verity-v2-local',container:'verity-v2-local-verity-db-1',user:'verity_v2_local',database:'verity_news_v2_local'},
 {module:'mba',project:'verity-v2-local',container:'verity-v2-local-mba-db-1',user:'mba_v2_local',database:'media_bias_atlas_v2_local'},
 {module:'verity',project:'verity-v2-backup-check',container:'verity-v2-backup-check-verity-1',user:'verity_v2_local',database:'verity_news_v2_verify'},
 {module:'mba',project:'verity-v2-backup-check',container:'verity-v2-backup-check-mba-1',user:'mba_v2_local',database:'media_bias_atlas_v2_verify'},
].map(Object.freeze));
function target(value){
 const found=TARGETS.find(t=>Object.keys(t).every(k=>value?.[k]===t[k]));
 if(!found)throw Error('Unknown local backup target');
 return found;
}
function safeEnvironment(inherited=process.env){
 const env={};
 for(const [k,v]of Object.entries(inherited))if(/^(PATH|PATHEXT|SYSTEMROOT|WINDIR|COMSPEC|TEMP|TMP|HOME|USERPROFILE|APPDATA|LOCALAPPDATA|ProgramData|ProgramFiles|ProgramFiles\(x86\))$/i.test(k)&&typeof v==='string')env[k]=v;
 return env;
}
async function execute(args,deps={}){
 if(deps.execute)return String(await deps.execute(args));
 try{return(await execFile('docker',args,{encoding:'utf8',env:safeEnvironment(),windowsHide:true,timeout:180000,maxBuffer:16*1024*1024})).stdout.trim();}
 catch{throw Error('Owned PostgreSQL command failed; private output omitted');}
}
async function connection(deps={}){
 const endpoint=(await execute(['context','inspect','--format','{{.Endpoints.docker.Host}}'],deps)).trim();
 if(!/^(?:unix:\/\/\/[^\r\n]+|npipe:\/\/\/\/\.\/pipe\/[^\r\n]+)$/.test(endpoint))throw Error('Local Docker endpoint required');
 if((await execute(['--host',endpoint,'info','--format','{{.OSType}}'],deps)).trim()!=='linux')throw Error('Local Linux Docker required');
 return endpoint;
}
async function owned(value,deps={}){
 const t=target(value),endpoint=await connection(deps);
 const format='{"name":{{json .Name}},"project":{{json (index .Config.Labels "com.docker.compose.project")}},"running":{{json .State.Running}}}';
 const info=JSON.parse(await execute(['--host',endpoint,'inspect','--format',format,t.container],deps));
 if(info.name!=='/'+t.container||info.project!==t.project||info.running!==true)throw Error('Local container ownership mismatch');
 return{target:t,endpoint};
}
async function assertOwned(value,deps={}){return(await owned(value,deps)).target;}
function quote(identifier){if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(identifier))throw Error('Unsafe table identifier');return '"'+identifier+'"';}
async function sql(t,endpoint,text,deps){
 return execute(['--host',endpoint,'exec',t.container,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U',t.user,'-d',t.database,'-c',text],deps);
}
async function fingerprint(value,deps={}){
 const{target:t,endpoint}=await owned(value,deps);
 const names=JSON.parse(await sql(t,endpoint,"SELECT COALESCE(json_agg(tablename ORDER BY tablename),'[]'::json) FROM pg_tables WHERE schemaname='public'",deps));
 if(!Array.isArray(names)||names.some(n=>typeof n!=='string'))throw Error('Table catalog refused');
 const statements=names.map(n=>`SELECT json_build_object('table','${n}','count',count(*)::text,'hash',md5(COALESCE(string_agg(md5(row_to_json(t)::text),'' ORDER BY md5(row_to_json(t)::text)),''))) FROM public.${quote(n)} t;`);
 const raw=await sql(t,endpoint,'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; '+statements.join(' ')+' COMMIT;',deps),tables={};
 for(const line of raw.split(/\r?\n/).filter(Boolean)){
  const row=JSON.parse(line);if(!names.includes(row.table)||!/^\d+$/.test(row.count)||!/^[a-f0-9]{32}$/.test(row.hash)||Object.hasOwn(tables,row.table))throw Error('Table fingerprint refused');
  tables[row.table]={count:row.count,hash:row.hash};
 }
 if(Object.keys(tables).length!==names.length)throw Error('Incomplete table fingerprint');
 return{version:'postgres-row-json-md5/v1',tables};
}
function absoluteDirectory(directory,create=false){
 if(typeof directory!=='string'||!path.isAbsolute(directory))throw Error('Absolute backup directory required');
 const resolved=path.resolve(directory);
 if(path.parse(resolved).root===resolved||/(?:^|[\\/])OneDrive(?:[^\\/]*)[\\/]/i.test(resolved))throw Error('Private nonsynced backup directory required');
 if(create)fs.mkdirSync(resolved,{recursive:true,mode:0o700});
 const stat=fs.lstatSync(resolved);if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('Backup directory must be a real directory');
 const real=fs.realpathSync(resolved);
 if(real.toLowerCase()!==resolved.toLowerCase())throw Error('Backup directory aliases refused');
 return real;
}
function inside(directory,name){
 if(typeof name!=='string'||path.basename(name)!==name||!/^[a-zA-Z0-9_.-]+$/.test(name)||['.','..'].includes(name))throw Error('Backup file traversal refused');
 const file=path.resolve(directory,name);if(path.dirname(file)!==path.resolve(directory))throw Error('Backup file escaped directory');
 if(fs.existsSync(file)&&fs.lstatSync(file).isSymbolicLink())throw Error('Backup file alias refused');
 return file;
}
function spawnOwned(args,deps={}){return(deps.spawn||cp.spawn)('docker',args,{env:safeEnvironment(),windowsHide:true,stdio:['pipe','pipe','pipe']});}
async function transfer(args,file,mode,deps={}){
 const directory=absoluteDirectory(path.dirname(file)),final=inside(directory,path.basename(file));
 if(mode==='dump'&&fs.existsSync(final))throw Error('Existing backup must not be overwritten');
 if(mode==='restore'&&(!fs.existsSync(final)||!fs.lstatSync(final).isFile()))throw Error('Backup file missing');
 const temporary=mode==='dump'?inside(directory,path.basename(final)+'.partial-'+crypto.randomUUID()):null;
 let child,stream;
 try{
  child=spawnOwned(args,deps);
  child.stderr?.resume();
  const ended=new Promise((resolve,reject)=>{child.once('error',()=>reject(Error('PostgreSQL backup process failed')));child.once('close',code=>code===0?resolve():reject(Error('PostgreSQL backup process failed')));});
  const watchdog=setTimeout(()=>child.kill('SIGTERM'),240000);watchdog.unref();
  try{
   if(mode==='dump'){child.stdin.end();stream=fs.createWriteStream(temporary,{flags:'wx',mode:0o600});await Promise.all([pipeline(child.stdout,stream),ended]);}
   else{stream=fs.createReadStream(final);child.stdout.resume();await Promise.all([pipeline(stream,child.stdin),ended]);}
  }finally{clearTimeout(watchdog);}
  if(temporary){if(fs.statSync(temporary).size<5)throw Error('Empty PostgreSQL archive');fs.renameSync(temporary,final);}
 }catch{
  child?.kill('SIGTERM');stream?.destroy();
  if(temporary&&fs.existsSync(temporary))fs.unlinkSync(temporary);
  throw Error('PostgreSQL archive transfer failed; private output omitted');
 }
 return final;
}
async function dump(value,file,deps={}){
 const{target:t,endpoint}=await owned(value,deps);
 return transfer(['--host',endpoint,'exec',t.container,'pg_dump','--format=custom','--no-owner','--no-privileges','-U',t.user,'-d',t.database],file,'dump',deps);
}
async function restoreEmpty(value,file,deps={}){
 const t=target(value);if(!['verity-v2-local','verity-v2-backup-check'].includes(t.project))throw Error('Restore cannot target original UAT data');
 const{endpoint}=await owned(t,deps);
 const count=await sql(t,endpoint,"SELECT count(*) FROM pg_tables WHERE schemaname='public'",deps);
 if(count.trim()!=='0')throw Error('Restore requires an empty target schema');
 return transfer(['--host',endpoint,'exec','-i',t.container,'pg_restore','--exit-on-error','--no-owner','--no-privileges','-U',t.user,'-d',t.database],file,'restore',deps);
}
function digest(file){return new Promise((resolve,reject)=>{const hash=crypto.createHash('sha256');const stream=fs.createReadStream(file);stream.on('data',data=>hash.update(data));stream.once('error',reject);stream.once('end',()=>resolve(hash.digest('hex')));});}
function same(a,b){return JSON.stringify(a)===JSON.stringify(b);}
async function createBackup({targets,directory,kind='daily',pinned=false},deps={}){
 if(!Array.isArray(targets)||targets.length!==2||new Set(targets.map(t=>target(t).module)).size!==2||new Set(targets.map(t=>t.project)).size!==1||targets[0].project==='verity-v2-backup-check')throw Error('One paired local source required');
 if(!['migration','daily','weekly','manual'].includes(kind)||typeof pinned!=='boolean')throw Error('Invalid backup policy');
 const base=absoluteDirectory(directory,true),id=new Date().toISOString().replace(/[:.]/g,'-')+'-'+crypto.randomUUID();
 const folder=inside(base,id);fs.mkdirSync(folder,{mode:0o700});
 const manifest={version:VERSION,id,kind,pinned,verified:false,createdAt:new Date().toISOString(),directory:folder,manifestFile:path.join(folder,'manifest.json'),files:{}};
 for(const value of targets){const t=target(value),before=await(deps.fingerprint||fingerprint)(t,deps),name=t.module+'.dump',file=inside(folder,name);
  await(deps.dump||dump)(t,file,deps);
  const after=await(deps.fingerprint||fingerprint)(t,deps);
  if(!same(before,after))throw Error('Source changed during backup; retry with writers paused');
  manifest.files[t.module]={file:name,sha256:await digest(file),bytes:fs.statSync(file).size,target:t,fingerprint:before};
 }
 fs.writeFileSync(manifest.manifestFile,JSON.stringify(manifest,null,2)+'\n',{flag:'wx',mode:0o600});
 return manifest;
}
function readManifest(input){
 const manifest=typeof input==='string'?JSON.parse(fs.readFileSync(input,'utf8')):input;
 if(manifest?.version!==VERSION||typeof manifest.id!=='string'||!/^\d{4}-\d{2}-\d{2}T[\w-]+-[a-f0-9-]{36}$/.test(manifest.id)||!['migration','daily','weekly','manual'].includes(manifest.kind)||typeof manifest.pinned!=='boolean'||typeof manifest.verified!=='boolean')throw Error('Backup manifest refused');
 const directory=absoluteDirectory(manifest.directory);
 if(path.basename(directory)!==manifest.id||path.resolve(manifest.manifestFile)!==inside(directory,'manifest.json')||(typeof input==='string'&&path.resolve(input)!==path.resolve(manifest.manifestFile)))throw Error('Manifest location mismatch');
 if(!manifest.files||Object.keys(manifest.files).sort().join(',')!=='mba,verity')throw Error('Paired backup files required');
 for(const [module,entry]of Object.entries(manifest.files)){
  if(target(entry.target).module!==module||entry.file!==module+'.dump'||!/^[a-f0-9]{64}$/.test(entry.sha256)||!Number.isSafeInteger(entry.bytes)||entry.bytes<5||entry.fingerprint?.version!=='postgres-row-json-md5/v1'||!entry.fingerprint.tables)throw Error('Backup entry refused');
  inside(directory,entry.file);
 }
 return manifest;
}
async function verifyFiles(input){
 const manifest=readManifest(input);
 for(const entry of Object.values(manifest.files)){const file=inside(manifest.directory,entry.file);if(!fs.lstatSync(file).isFile()||fs.statSync(file).size!==entry.bytes||await digest(file)!==entry.sha256)throw Error('Backup archive integrity mismatch');}
 return manifest;
}
/** Requires real restore destinations; successful pg_dump alone never marks a backup verified. */
async function markVerified(manifestFile,restoredTargets,deps={}){
 const manifest=await verifyFiles(manifestFile);
 if(!Array.isArray(restoredTargets)||restoredTargets.length!==2||new Set(restoredTargets.map(t=>target(t).module)).size!==2)throw Error('Paired restored destinations required');
 const restored={};
 for(const value of restoredTargets){const t=target(value);if(!['verity-v2-local','verity-v2-backup-check'].includes(t.project))throw Error('Restore proof target refused');
  const actual=await(deps.fingerprint||fingerprint)(t,deps);if(!same(actual,manifest.files[t.module].fingerprint))throw Error('Restored database differs from backup');restored[t.module]=t;
 }
 manifest.verified=true;manifest.verification={at:new Date().toISOString(),method:'full-public-table-fingerprint-after-restore',targets:restored};
 const temporary=inside(manifest.directory,'manifest.verified-'+crypto.randomUUID()+'.json');fs.writeFileSync(temporary,JSON.stringify(manifest,null,2)+'\n',{flag:'wx',mode:0o600});fs.renameSync(temporary,manifestFile);return manifest;
}
async function rotate(root,{daily=7,weekly=4}={}){
 if(!Number.isInteger(daily)||daily<1||daily>90||!Number.isInteger(weekly)||weekly<1||weekly>52)throw Error('Invalid backup rotation');
 const base=absoluteDirectory(root),entries=[];
 for(const item of fs.readdirSync(base,{withFileTypes:true})){
  if(!item.isDirectory()||item.isSymbolicLink())continue;
  const file=path.join(base,item.name,'manifest.json');if(!fs.existsSync(file))continue;
  const manifest=await verifyFiles(file);if(path.dirname(manifest.directory)!==base)throw Error('Backup rotation directory mismatch');entries.push(manifest);
 }
 const verified=entries.filter(m=>m.verified);
 if(verified.length===0)throw Error('A verified backup is required before rotation');
 const latest=verified.slice().sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0];
 const candidates=[];
 for(const kind of ['daily','weekly']){
  const list=entries.filter(m=>m.verified&&!m.pinned&&m.kind===kind).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  candidates.push(...list.slice(kind==='daily'?daily:weekly));
 }
 const removed=[];
 for(const manifest of candidates){if(manifest.id===latest.id)continue;
  // Recheck each archive before deleting only its fixed files. No recursive deletion.
  await verifyFiles(manifest.manifestFile);
  const allowed=new Set(['manifest.json',...Object.values(manifest.files).map(x=>x.file)]);
  if(fs.readdirSync(manifest.directory).some(name=>!allowed.has(name)))throw Error('Unrecognized files in rotation target');
  for(const name of allowed)fs.unlinkSync(inside(manifest.directory,name));fs.rmdirSync(manifest.directory);removed.push(manifest.id);
 }
 return{removed,verifiedKept:verified.length-removed.length,pinnedPreserved:entries.filter(m=>m.pinned).length};
}
module.exports={VERSION,TARGETS,target,safeEnvironment,quote,assertOwned,fingerprint,dump,restoreEmpty,createBackup,verifyFiles,markVerified,rotate};
