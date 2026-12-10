// One-way local handoff only after a fully verified restore. Source data is retained as rollback copies.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {createRequire}=require('node:module');
const settings=require('./settings.cjs'),privacy=require('./private.cjs'),backup=require('./backup.cjs'),ci=require('../ci/integration.cjs');
const ROOT=path.resolve(__dirname,'../..'),OLD=path.join(ROOT,'tmp/uat/status.json');
const sources=()=>backup.TARGETS.filter(t=>t.project==='verity-v2-uat'),destinations=()=>backup.TARGETS.filter(t=>t.project==='verity-v2-local');
async function command(args,env=backup.safeEnvironment()){return require('./docker.cjs').command(args,{env});}
async function sourceReadOnly(value){for(const t of sources()){const text=value?`ALTER DATABASE "${t.database}" SET default_transaction_read_only=on;`:`SET default_transaction_read_only=off; ALTER DATABASE "${t.database}" SET default_transaction_read_only=off;`;await command(['exec',t.container,'psql','-X','-v','ON_ERROR_STOP=1','-U',t.user,'-d',t.database,'-c',text]);if(value)await command(['exec',t.container,'psql','-X','-v','ON_ERROR_STOP=1','-U',t.user,'-d',t.database,'-c',"SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid();"]);}}
async function main(){
 const location=settings.paths(),old=JSON.parse(fs.readFileSync(OLD,'utf8'));
 assert.equal(old.project,'verity-v2-uat');assert.equal(old.ready,true);assert.equal(fs.readFileSync(path.join(ROOT,'tmp/uat/owned'),'utf8'),old.session);process.kill(old.pid,0);
 if(fs.existsSync(location.privateFile))throw Error('Existing persistent private configuration refused');
 for(const t of destinations()){const existing=await command(['ps','-a','--filter','name=^/'+t.container+'$','--format','{{.ID}}']);if(existing)throw Error('Existing persistent target refused');}
 for(const name of ['verity-v2-local-verity-data','verity-v2-local-mba-data']){const existing=await command(['volume','ls','--filter','name=^'+name+'$','--format','{{.Name}}']);if(existing)throw Error('Existing persistent volume refused before first migration');}
 for(const port of [55434,55435])await ci.assertFreePort(port);
 const html=await(await fetch('http://127.0.0.1:3166/',{signal:AbortSignal.timeout(5000)})).text();
 const $=createRequire(path.join(ROOT,'backend/package.json'))('cheerio').load(html),cards=$('section.card');
 const identities=old.identities.map((identity,index)=>{const inputs=cards.eq(index).find('input');assert.equal(inputs.eq(0).attr('value'),identity.email);const password=inputs.eq(1).attr('value');assert.ok(password&&password.length>=32);return{...identity,password};});assert.equal(identities.length,3);
 const privateConfig={profile:settings.PROFILE,createdAt:new Date().toISOString(),migrationComplete:false,databases:{verity:{password:crypto.randomBytes(32).toString('hex')},mba:{password:crypto.randomBytes(32).toString('hex')}},identities};
 privacy.write(location.privateFile,privateConfig);
 const policyFile=path.join(location.root,'policy.json');if(!fs.existsSync(policyFile))fs.writeFileSync(policyFile,JSON.stringify(require('./storage-policy.cjs').DEFAULT_POLICY,null,2)+'\n',{flag:'wx',mode:0o600});
 const composeEnv={...backup.safeEnvironment(),VERITY_LOCAL_DB_PASSWORD:privateConfig.databases.verity.password,MBA_LOCAL_DB_PASSWORD:privateConfig.databases.mba.password};
 const compose=['compose','-p',settings.PROJECT,'-f',path.join(ROOT,'tools/local/compose.persistent.yml')];
 let frozen=false,verified=false;
 try{
  await command([...compose,'up','-d','--wait','--wait-timeout','90'],composeEnv);
  for(const t of destinations())await backup.assertOwned(t);await require('./docker.cjs').assertPersistentData();
  fs.writeFileSync(OLD,JSON.stringify({...old,ready:false,stage:'persistent-migration'},null,2)+'\n');
  frozen=true;await sourceReadOnly(true);
  const copied=await backup.createBackup({targets:sources(),directory:location.backups,kind:'migration',pinned:true});
  for(const t of destinations())await backup.restoreEmpty(t,path.join(copied.directory,copied.files[t.module].file));
  await backup.markVerified(copied.manifestFile,destinations());
  // Recreate neither databases nor volumes: restart tests durable storage directly.
  await command(['restart','--timeout','30',...destinations().map(t=>t.container)]);
  for(const t of destinations()){let ready=false;for(let i=0;i<80;i++){try{await command(['exec',t.container,'pg_isready','-h','127.0.0.1','-U',t.user,'-d',t.database]);ready=true;break;}catch{await new Promise(r=>setTimeout(r,250));}}if(!ready)throw Error('Persistent database restart failed');}
  await backup.markVerified(copied.manifestFile,destinations());verified=true;
  const stopCode=`$ErrorActionPreference='Stop'; $expected=${old.pid}; $rootProcess=Get-CimInstance Win32_Process -Filter ('ProcessId='+$expected); if($rootProcess.Name -ne 'node.exe' -or -not $rootProcess.CommandLine.Contains('tools/uat/local.cjs')) {throw 'Original UAT owner mismatch'}; $connections=@(Get-NetTCPConnection -State Listen | Where-Object {$_.LocalPort -in 3160,3162,3164 -and $_.LocalAddress -eq '127.0.0.1'}); if($connections.Count -ne 3){throw 'Application ownership incomplete'}; $items=@($connections | ForEach-Object {Get-CimInstance Win32_Process -Filter ('ProcessId='+$_.OwningProcess)}); foreach($p in $items){if($p.Name -ne 'node.exe' -or -not $p.CommandLine.Contains('verity-news-TFM')){throw 'Unowned local process'}}; $parents=@($items.ParentProcessId | Select-Object -Unique); foreach($pidValue in $parents){if($pidValue -ne $expected){$p=Get-CimInstance Win32_Process -Filter ('ProcessId='+$pidValue);if($p.Name -ne 'node.exe' -or -not $p.CommandLine.Contains('tmp/uat/reload-current.cjs')){throw 'Unowned application supervisor'}}}; $workerParents=@($items.ProcessId); Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object {$_.ParentProcessId -in $workerParents -and $_.CommandLine.Contains('uat-live-rss.ts')} | ForEach-Object {Stop-Process -Id $_.ProcessId -Force}; foreach($p in $items){Stop-Process -Id $p.ProcessId -Force}; foreach($pidValue in $parents){if($pidValue -ne $expected){Stop-Process -Id $pidValue -Force}}; Stop-Process -Id $expected -Force; Write-Output 'Owned temporary app stopped; accounts retained.'`;
  await ci.execute('powershell.exe',['-NoProfile','-NonInteractive','-Command',stopCode],{cwd:ROOT,env:backup.safeEnvironment(),capture:true,timeout:30000});
  await command(['stop','--timeout','30',...sources().map(t=>t.container)]);
  privateConfig.migrationComplete=true;privateConfig.migration={backupId:copied.id,manifestFile:copied.manifestFile,completedAt:new Date().toISOString()};privacy.write(location.privateFile,privateConfig);
  const summary={profile:settings.PROFILE,at:new Date().toISOString(),backupId:copied.id,manifestFile:copied.manifestFile,verified:true,restartVerified:true,allTableFingerprintsPreserved:true,identitiesPreserved:true,sourcesStopped:true,modules:Object.fromEntries(Object.entries(copied.files).map(([kind,info])=>[kind,{articles:info.fingerprint.tables.articles?.count||'0',tables:Object.keys(info.fingerprint.tables).length}]))};
  fs.writeFileSync(path.join(location.root,'migration.json'),JSON.stringify(summary,null,2)+'\n',{mode:0o600});
  fs.writeFileSync(path.join(location.root,'backup-last.json'),JSON.stringify({backupId:copied.id,manifestFile:copied.manifestFile,verified:true,createdAt:new Date().toISOString()})+'\n',{mode:0o600});
  fs.writeFileSync(path.join(location.root,'backup-weekly-last.json'),JSON.stringify({backupId:copied.id,manifestFile:copied.manifestFile,verified:true,createdAt:new Date().toISOString()})+'\n',{mode:0o600});
  fs.writeFileSync(OLD,JSON.stringify({...old,ready:false,stage:'migrated-to-persistent',newProfile:settings.PROFILE},null,2)+'\n');
  console.log(JSON.stringify(summary));
 }catch{
  if(frozen&&!verified){await sourceReadOnly(false).catch(()=>undefined);fs.writeFileSync(OLD,JSON.stringify(old,null,2)+'\n');}
  throw Error('Persistent migration incomplete; original backup and data retained; inspect safe migration stage');
 }
}
if(require.main===module){if(process.argv[2]==='run')main().catch(error=>{console.error(error.message);process.exitCode=1;});else console.log(JSON.stringify({profile:settings.PROFILE,defaultConnects:false,operation:'migrate owned UAT to empty dedicated persistent volumes',execute:'run',preserves:'all tables and staging identities; verified backup and restore required'}));}module.exports={main};
