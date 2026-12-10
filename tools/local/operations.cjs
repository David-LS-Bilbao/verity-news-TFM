// Owned local measurements and retention previews. This module has no deletion operation.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process');
const {promisify}=require('node:util');
const settings=require('./settings.cjs'),backup=require('./backup.cjs'),storage=require('./storage-policy.cjs');
const execFile=promisify(cp.execFile),windows=path.win32;
const STATUS_VERSION='verity-local-storage-status/v1';
const integer=value=>Number.isSafeInteger(value)&&value>=0;
function targets(){return Object.freeze(Object.entries(settings.TARGETS).map(([module,target])=>Object.freeze({...target,module,project:settings.PROJECT})));}
function locations(env){return settings.paths(env);}
function policyId(policy){return crypto.createHash('sha256').update(JSON.stringify(Object.keys(storage.DEFAULT_POLICY).map(key=>[key,policy[key]]))).digest('hex');}
function readPolicy(env=process.env,deps={}){
 const file=windows.join(locations(env).root,'policy.json');
 try{return storage.validatePolicy(JSON.parse((deps.readFile||fs.readFileSync)(file,'utf8')));}
 catch{throw Object.assign(Error('A valid persistent local storage policy is required'),{code:'LOCAL_STORAGE_POLICY_INVALID'});}
}
function assertPersistent(env){if(env.VERITY_LOCAL_PERSISTENT!=='true')throw Error('Explicit persistent local profile required');}
async function docker(args,env,deps){
 if(deps.execute)return String(await deps.execute(args));
 try{return(await execFile('docker',args,{env:backup.safeEnvironment(env),encoding:'utf8',windowsHide:true,timeout:60000,maxBuffer:2*1024*1024})).stdout.trim();}
 catch{throw Error('Owned local storage measurement failed; private output omitted');}
}
async function endpoint(env,deps){
 const value=(await docker(['context','inspect','--format','{{.Endpoints.docker.Host}}'],env,deps)).trim();
 if(!/^(?:unix:\/\/\/[^\r\n]+|npipe:\/\/\/\/\.\/pipe\/[^\r\n]+)$/.test(value))throw Error('Local Docker endpoint required');
 return value;
}
async function owned(target,host,env,deps){
 // Pin every subsequent Docker call to the exact endpoint checked here.
 const execute=args=>args[0]==='context'?host:docker(args,env,deps);
 await(deps.assertOwned||backup.assertOwned)(target,{execute});
}
async function query(target,host,text,env,deps){
 return docker(['--host',host,'exec',target.container,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U',target.user,'-d',target.database,'-c',text],env,deps);
}
function parseDf(raw,name){
 const lines=String(raw).trim().split(/\r?\n/);if(lines.length<2)throw Error('Filesystem measurement missing');
 const parts=lines[lines.length-1].trim().split(/\s+/);
 const totalBytes=Number(parts[1]),freeBytes=Number(parts[3]);
 if(parts.length!==6||!parts[5].startsWith('/')||!integer(totalBytes)||totalBytes===0||!integer(freeBytes)||freeBytes>totalBytes)throw Error('Filesystem measurement refused');
 return{name,totalBytes,freeBytes};
}
function safeNumber(value){const number=Number(value);if(!integer(number))throw Error('Byte count exceeds safe integer range');return number;}
async function hostSpace(directory,env,deps){
 if(deps.hostSpace)return deps.hostSpace(directory);
 try{
  const stat=(deps.statfs||fs.statfsSync)(directory,{bigint:true});
  return{totalBytes:safeNumber(BigInt(stat.bsize)*BigInt(stat.blocks)),freeBytes:safeNumber(BigInt(stat.bsize)*BigInt(stat.bavail))};
 }catch{
  // Windows Node builds may lack statfs support. Only aggregate PSDrive values are returned.
  const literal="'"+directory.replace(/'/g,"''")+"'";
  const script='$localItem=Get-Item -LiteralPath '+literal+' -ErrorAction Stop; $localDrive=$localItem.PSDrive; if ($null -eq $localDrive.Free -or $null -eq $localDrive.Used) { throw "Drive measurement unavailable" }; [pscustomobject]@{totalBytes=[long]($localDrive.Free+$localDrive.Used);freeBytes=[long]$localDrive.Free} | ConvertTo-Json -Compress';
  const encoded=Buffer.from(script,'utf16le').toString('base64');
  try{const response=await(deps.execFile||execFile)('powershell.exe',['-NoProfile','-NonInteractive','-EncodedCommand',encoded],{env:backup.safeEnvironment(env),encoding:'utf8',windowsHide:true,timeout:15000,maxBuffer:65536});return JSON.parse(response.stdout);}
  catch{throw Error('Host filesystem measurement failed; private output omitted');}
 }
}
function directoryBytes(directory,deps={}){
 if(deps.directoryBytes)return deps.directoryBytes(directory);
 const io=deps.fs||fs,base=windows.resolve(directory),stack=[base];let bytes=0,visited=0;
 const first=io.lstatSync(base);if(!first.isDirectory()||first.isSymbolicLink())throw Error('Backup directory must be real');
 while(stack.length){
  const current=stack.pop(),real=io.realpathSync(current),relative=windows.relative(base,real);
  if(relative==='..'||relative.startsWith('..'+windows.sep)||windows.isAbsolute(relative))throw Error('Backup directory escaped its root');
  for(const entry of io.readdirSync(current,{withFileTypes:true})){
   if(++visited>100000)throw Error('Backup directory scan limit reached');
   const child=windows.resolve(current,entry.name),rel=windows.relative(base,child);
   if(rel==='..'||rel.startsWith('..'+windows.sep)||windows.isAbsolute(rel))throw Error('Backup entry escaped its root');
   const stat=io.lstatSync(child);if(stat.isSymbolicLink())continue;
   if(stat.isDirectory())stack.push(child);
   else if(stat.isFile()){bytes+=stat.size;if(!integer(bytes))throw Error('Backup size exceeds safe range');}
   else throw Error('Unsupported backup directory entry');
  }
 }
 return bytes;
}
async function measure(env=process.env,deps={}){
 assertPersistent(env);const location=locations(env),host=await endpoint(env,deps),databases={},filesystems=[];
 for(const target of targets()){
  await owned(target,host,env,deps);
  const sql="BEGIN READ ONLY; SELECT json_build_object('database',current_database(),'owner',current_user,'bytes',pg_database_size(current_database()),'articles',(SELECT COUNT(*) FROM public.articles)); COMMIT;";
  const data=JSON.parse(await query(target,host,sql,env,deps));
  if(data.database!==target.database||data.owner!==target.user||!integer(data.bytes)||data.bytes===0||!integer(data.articles))throw Error('Database identity or measurement refused');
  databases[target.module]={bytes:data.bytes,articles:data.articles};
  const raw=await docker(['--host',host,'exec',target.container,'df','-B1','-P','/var/lib/postgresql/data'],env,deps);
  filesystems.push(parseDf(raw,'docker-'+target.module));
 }
 for(const[name,directory]of [['profile-state',location.root],['backup-storage',location.backups]]){
  const space=await hostSpace(directory,env,deps);filesystems.push({name,totalBytes:space.totalBytes,freeBytes:space.freeBytes});
 }
 const measured={databases,filesystems,backupBytes:directoryBytes(location.backups,deps)};
 if(storage.assessSpace(measured).alerts.includes('invalid_measurements'))throw Error('Incomplete storage measurement');
 return measured;
}
function writeJson(file,value){
 const directory=windows.dirname(file);fs.mkdirSync(directory,{recursive:true,mode:0o700});
 if(fs.lstatSync(directory).isSymbolicLink()||windows.resolve(fs.realpathSync(directory)).toLowerCase()!==windows.resolve(directory).toLowerCase())throw Error('State directory alias refused');
 if(fs.existsSync(file)&&fs.lstatSync(file).isSymbolicLink())throw Error('State file alias refused');
 const temporary=windows.join(directory,'.'+windows.basename(file)+'.'+crypto.randomUUID()+'.tmp');
 if(windows.dirname(temporary)!==directory)throw Error('State write escaped directory');
 fs.writeFileSync(temporary,JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600});
 try{fs.renameSync(temporary,file);}catch(error){if(fs.existsSync(temporary))fs.unlinkSync(temporary);throw error;}
}
function nowValue(deps){const value=deps.now?deps.now():new Date();const date=value instanceof Date?new Date(value):new Date(value);if(!Number.isFinite(date.getTime()))throw Error('Invalid measurement clock');return date;}
function blocked(now){return{version:STATUS_VERSION,profile:settings.PROFILE,checkedAt:now.toISOString(),state:'blocked',canIngest:false,alerts:['measurement_failed'],usedBytes:null,percent:null,remainingBytes:null,databaseBudgetBytes:null,retentionMode:'preview',automaticDeletion:false,backupBytes:null};}
async function checkSpace(env=process.env,{force=false}={},deps={}){
 const now=nowValue(deps);let file;
 try{
  assertPersistent(env);const location=locations(env);file=location.status;
  const policy=(deps.readPolicy||readPolicy)(env,deps),id=policyId(policy);
  if(!force){
   try{
    const cached=JSON.parse((deps.readFile||fs.readFileSync)(file,'utf8')),time=new Date(cached.checkedAt).getTime();
    const evaluated=storage.assessSpace(cached.measurements,policy);
    if(cached.version===STATUS_VERSION&&cached.profile===settings.PROFILE&&cached.policyId===id&&Number.isFinite(time)&&time<=now.getTime()&&now.getTime()-time<60000&&
       cached.state===evaluated.state&&cached.canIngest===evaluated.canIngest&&cached.usedBytes===evaluated.usedBytes){return cached;}
   }catch{/* No usable recent measurement: measure the owned targets again. */}
  }
  const measurements=await(deps.measure||measure)(env,deps),assessment=storage.assessSpace(measurements,policy);
  const status={version:STATUS_VERSION,profile:settings.PROFILE,checkedAt:now.toISOString(),policyId:id,...assessment,measurements};
  (deps.write||writeJson)(file,status);return status;
 }catch{
  const status=blocked(now);if(file)try{(deps.write||writeJson)(file,status);}catch{/* The returned guard remains closed if status cannot be saved. */}
  return status;
 }
}
async function requireSpace(env=process.env,deps={}){
 if((deps.exists||fs.existsSync)(windows.join(locations(env).root,'maintenance.json')))throw Object.assign(Error('Local maintenance blocks ingestion'),{code:'LOCAL_STORAGE_BLOCKED'});
 const status=await checkSpace(env,{},deps);
 if(status.profile!==settings.PROFILE||status.canIngest!==true||!['normal','warning','retention_due'].includes(status.state)){
  throw Object.assign(Error('Local storage guard blocked new ingestion'),{code:'LOCAL_STORAGE_BLOCKED',alerts:status.alerts});
 }
 return status;
}
async function retentionPreview(env=process.env,{reference}={},deps={}){
 assertPersistent(env);const location=locations(env),policy=(deps.readPolicy||readPolicy)(env,deps);
 const date=reference===undefined?nowValue(deps):new Date(reference);
 if(!Number.isFinite(date.getTime())||(typeof reference==='string'&&date.toISOString()!==reference))throw Error('Canonical UTC reference required');
 const cutoff=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate())-policy.newsRetentionDays*86400000);
 if(!Number.isFinite(cutoff.getTime()))throw Error('Retention cutoff out of range');
 const iso=cutoff.toISOString(),host=await endpoint(env,deps),target=targets().find(item=>item.module==='verity');await owned(target,host,env,deps);
 const sql=`BEGIN READ ONLY; SET LOCAL TIME ZONE 'UTC';
 WITH candidates AS (
  SELECT a.id,a."publishedAt" FROM public.articles a WHERE a."publishedAt"<'${iso}'::timestamptz
   AND NOT EXISTS (SELECT 1 FROM public.favorites f WHERE f."articleId"=a.id)
 ), grouped AS (SELECT "publishedAt"::date::text AS day,count(*) AS count FROM candidates GROUP BY "publishedAt"::date)
 SELECT json_build_object('database',current_database(),'owner',current_user,
  'eligibleArticles',(SELECT count(*) FROM candidates),
  'protectedFavorites',(SELECT count(*) FROM public.articles a WHERE a."publishedAt"<'${iso}'::timestamptz AND EXISTS (SELECT 1 FROM public.favorites f WHERE f."articleId"=a.id)),
  'days',(SELECT COALESCE(json_agg(grouped ORDER BY day),'[]'::json) FROM grouped),
  'candidateHash',(SELECT md5(COALESCE(string_agg(md5(id::text||'|'||"publishedAt"::text),'' ORDER BY id::text),'')) FROM candidates)); COMMIT;`;
 const row=JSON.parse(await query(target,host,sql,env,deps));
 if(row.database!==target.database||row.owner!==target.user||!integer(row.eligibleArticles)||!integer(row.protectedFavorites)||!Array.isArray(row.days)||!/^[a-f0-9]{32}$/.test(row.candidateHash))throw Error('Retention preview refused');
 let count=0,last='';for(const item of row.days){if(!item||!/^\d{4}-\d{2}-\d{2}$/.test(item.day)||item.day<=last||item.day>=iso.slice(0,10)||!integer(item.count)||item.count===0)throw Error('Retention day group refused');count+=item.count;last=item.day;}
 if(count!==row.eligibleArticles)throw Error('Incomplete retention preview');
 const canonical={profile:settings.PROFILE,module:'verity',cutoff:iso,policyId:policyId(policy),eligibleArticles:row.eligibleArticles,protectedFavorites:row.protectedFavorites,days:row.days,candidateHash:row.candidateHash};
 const previewId=crypto.createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
 const preview={mode:'preview',profile:settings.PROFILE,module:'verity',reference:date.toISOString(),cutoff:iso,policy,eligibleArticles:row.eligibleArticles,protectedFavorites:row.protectedFavorites,days:row.days,previewId};
 (deps.write||writeJson)(windows.join(location.root,'retention-preview.json'),preview);return preview;
}
module.exports={targets,readPolicy,measure,checkSpace,requireSpace,retentionPreview};
