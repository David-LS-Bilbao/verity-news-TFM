// Owned local operations tested without Docker, databases, real backups or external services.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const ops=require('../../tools/local/operations.cjs'),settings=require('../../tools/local/settings.cjs'),{DEFAULT_POLICY}=require('../../tools/local/storage-policy.cjs');
const GiB=1024**3;
const env={LOCALAPPDATA:'C:\\Users\\fixture\\AppData\\Local',VERITY_LOCAL_PERSISTENT:'true'};
const location=settings.paths(env);
const healthy=()=>({databases:{verity:{bytes:10*1024**2,articles:761},mba:{bytes:8*1024**2,articles:8}},filesystems:[{name:'data',totalBytes:100*GiB,freeBytes:80*GiB}],backupBytes:1024});
function fixture(options={}){
 const calls=[],writes=[];
 const deps={
  execute:async args=>{
   calls.push(args);
   if(args[0]==='context')return options.endpoint||'npipe:////./pipe/dockerDesktopLinuxEngine';
   if(args.includes('info'))return 'linux';
   const target=ops.targets().find(t=>args.includes(t.container));
   if(!target)throw Error('Unexpected mocked target');
   if(args.includes('inspect'))return JSON.stringify({name:'/'+target.container,project:settings.PROJECT,running:true});
   if(args.includes('df'))return options.df||'Filesystem 1B-blocks Used Available Use% Mounted on\n/dev/sda 107374182400 1073741824 106300440576 1% /var/lib/postgresql/data';
   if(args.includes('psql')){
    const sql=args[args.length-1];
    if(sql.includes('WITH candidates'))return JSON.stringify({database:target.database,owner:target.user,eligibleArticles:3,protectedFavorites:1,days:[{day:'2026-10-01',count:1},{day:'2026-11-09',count:2}],candidateHash:'a'.repeat(32),...options.preview});
    return JSON.stringify({database:target.database,owner:target.user,bytes:target.module==='verity'?10*1024**2:8*1024**2,articles:target.module==='verity'?761:8,...options.database});
   }
   throw Error('Unexpected mocked command');
  },
  hostSpace:async()=>({totalBytes:100*GiB,freeBytes:80*GiB}),
  directoryBytes:()=>1024,
  readPolicy:()=>DEFAULT_POLICY,
  write:(file,value)=>writes.push({file,value}),
 };
 return{deps,calls,writes};
}
function memory(options={}){
 const files=new Map(),written=[];let measured=0,clock=Date.parse('2026-12-10T12:00:00Z');
 const deps={readPolicy:()=>options.policy||DEFAULT_POLICY,readFile:file=>{if(!files.has(file))throw Error('missing');return files.get(file);},write:(file,value)=>{written.push(value);files.set(file,JSON.stringify(value));},measure:async()=>{measured++;if(options.failure)throw Error('private driver credentials');return options.measurements||healthy();},now:()=>new Date(clock)};
 return{deps,files,written,calls:()=>measured,advance:ms=>clock+=ms};
}

test('operations only enumerate the two explicit persistent targets, never disposable or production databases',()=>{
 const targets=ops.targets();assert.equal(targets.length,2);assert.ok(Object.isFrozen(targets));
 for(const t of targets){assert.equal(t.project,settings.PROJECT);assert.equal(t.container,settings.TARGETS[t.module].container);assert.ok(!t.database.includes('integration'));}
});
test('policy file is explicit and validated without falling back to unsafe defaults',()=>{
 const readFile=(file,encoding)=>{assert.equal(file,path.win32.join(location.root,'policy.json'));assert.equal(encoding,'utf8');return JSON.stringify(DEFAULT_POLICY);};
 assert.deepEqual(ops.readPolicy(env,{readFile}),DEFAULT_POLICY);
 for(const value of ['not-json','{}',JSON.stringify({...DEFAULT_POLICY,keepFavorites:false})])assert.throws(()=>ops.readPolicy(env,{readFile:()=>value}),{code:'LOCAL_STORAGE_POLICY_INVALID'});
 assert.throws(()=>ops.readPolicy(env,{readFile:()=>{throw Error('private path');}}),{code:'LOCAL_STORAGE_POLICY_INVALID'});
});
test('measure pins the local Docker endpoint, checks ownership and reads aggregates for two DBs and four filesystems',async()=>{
 const f=fixture(),data=await ops.measure(env,f.deps);
 assert.deepEqual(data.databases,{verity:{bytes:10*1024**2,articles:761},mba:{bytes:8*1024**2,articles:8}});assert.equal(data.filesystems.length,4);assert.equal(data.backupBytes,1024);
 assert.deepEqual(data.filesystems.map(x=>x.name),['docker-verity','docker-mba','profile-state','backup-storage']);
 for(const args of f.calls.filter(x=>x[0]!=='context')){assert.equal(args[0],'--host');assert.equal(args[1],'npipe:////./pipe/dockerDesktopLinuxEngine');}
 for(const t of ops.targets()){
  const inspected=f.calls.findIndex(a=>a.includes('inspect')&&a.includes(t.container)),queried=f.calls.findIndex(a=>a.includes('psql')&&a.includes(t.container));assert.ok(inspected>=0&&queried>inspected);
 }
 assert.equal(f.writes.length,0);
});
test('measure refuses a remote Docker context, incorrect DB identity and malformed filesystem output',async()=>{
 const remote=fixture({endpoint:'tcp://production.invalid:2376'});await assert.rejects(ops.measure(env,remote.deps),/Local Docker/);assert.equal(remote.calls.length,1);
 await assert.rejects(ops.measure(env,fixture({database:{owner:'postgres'}}).deps),/identity/);
 await assert.rejects(ops.measure(env,fixture({database:{database:'verity_news'}}).deps),/identity/);
 await assert.rejects(ops.measure(env,fixture({df:'invalid filesystem'}).deps),/Filesystem/);
 await assert.rejects(ops.measure({...env,VERITY_LOCAL_PERSISTENT:'false'},fixture().deps),/persistent/);
});
test('Windows statfs fallback uses aggregate drive data and never forwards secret environment values',async()=>{
 const f=fixture();delete f.deps.hostSpace;f.deps.statfs=()=>{throw Error('ENOSYS');};let powershellCalls=0;
 f.deps.execFile=async(executable,args,options)=>{powershellCalls++;assert.equal(executable,'powershell.exe');assert.ok(args.includes('-EncodedCommand'));assert.equal(options.windowsHide,true);assert.ok(!options.env.GEMINI_API_KEY&&!options.env.NODE_OPTIONS&&!options.env.ADMIN_API_SECRET);const script=Buffer.from(args[args.length-1],'base64').toString('utf16le');assert.ok(script.includes('Get-Item -LiteralPath'));return{stdout:JSON.stringify({totalBytes:100*GiB,freeBytes:80*GiB})};};
 const data=await ops.measure({...env,GEMINI_API_KEY:'fixture',ADMIN_API_SECRET:'fixture',NODE_OPTIONS:'fixture'},f.deps);assert.equal(powershellCalls,2);assert.equal(data.filesystems.length,4);
});
test('backup scan totals owned files and does not follow symlink entries',async()=>{
 const f=fixture();delete f.deps.directoryBytes;const base=location.backups,nested=path.win32.join(base,'day'),file=path.win32.join(base,'one.dump'),second=path.win32.join(nested,'two.dump'),link=path.win32.join(base,'outside');
 const entries=new Map([[base,{kind:'dir'}],[nested,{kind:'dir'}],[file,{kind:'file',size:10}],[second,{kind:'file',size:20}],[link,{kind:'link'}]]),read=[];
 f.deps.fs={lstatSync:p=>{const e=entries.get(p);if(!e)throw Error('Unowned entry');return{isDirectory:()=>e.kind==='dir',isFile:()=>e.kind==='file',isSymbolicLink:()=>e.kind==='link',size:e.size};},realpathSync:p=>p,readdirSync:p=>{read.push(p);return(p===base?['one.dump','day','outside']:['two.dump']).map(name=>({name}));}};
 const result=await ops.measure(env,f.deps);assert.equal(result.backupBytes,30);assert.ok(!read.includes(link));
 f.deps.fs.realpathSync=()=> 'C:\\outside';await assert.rejects(ops.measure(env,f.deps),/escaped/);
});
test('space status caches only a matching policy and profile for less than sixty seconds',async()=>{
 const m=memory(),first=await ops.checkSpace(env,{},m.deps);assert.equal(first.state,'normal');assert.equal(first.canIngest,true);assert.equal(m.calls(),1);
 m.advance(59999);const cached=await ops.checkSpace(env,{},m.deps);assert.equal(cached.checkedAt,first.checkedAt);assert.equal(m.calls(),1);
 m.advance(1);const next=await ops.checkSpace(env,{},m.deps);assert.notEqual(next.checkedAt,first.checkedAt);assert.equal(m.calls(),2);
 await ops.checkSpace(env,{force:true},m.deps);assert.equal(m.calls(),3);
});
test('changed policy, future timestamps or inconsistent cached flags force a fresh owned measurement',async()=>{
 const m=memory();await ops.checkSpace(env,{},m.deps);
 m.deps.readPolicy=()=>({...DEFAULT_POLICY,warningPercent:69});await ops.checkSpace(env,{},m.deps);assert.equal(m.calls(),2);
 const current=JSON.parse(m.files.get(location.status));current.checkedAt='2099-01-01T00:00:00.000Z';m.files.set(location.status,JSON.stringify(current));await ops.checkSpace(env,{},m.deps);assert.equal(m.calls(),3);
 const invalid=JSON.parse(m.files.get(location.status));invalid.canIngest=false;m.files.set(location.status,JSON.stringify(invalid));await ops.checkSpace(env,{},m.deps);assert.equal(m.calls(),4);
});
test('measurement or policy failures close the guard without publishing driver output',async()=>{
 const m=memory({failure:true}),status=await ops.checkSpace(env,{force:true},m.deps);assert.equal(status.canIngest,false);assert.equal(status.state,'blocked');assert.deepEqual(status.alerts,['measurement_failed']);assert.ok(!JSON.stringify(status).includes('credentials'));
 await assert.rejects(ops.requireSpace(env,m.deps),{code:'LOCAL_STORAGE_BLOCKED'});
 const p=memory();p.deps.readPolicy=()=>{throw Error('private policy path');};assert.equal((await ops.checkSpace(env,{},p.deps)).canIngest,false);
 const w=memory();w.deps.write=()=>{throw Error('disk full');};assert.equal((await ops.checkSpace(env,{},w.deps)).canIngest,false);
});
test('requireSpace rejects real critical thresholds and permits a healthy profile',async()=>{
 const low=healthy();low.filesystems[0].freeBytes=GiB;
 await assert.rejects(ops.requireSpace(env,memory({measurements:low}).deps),{code:'LOCAL_STORAGE_BLOCKED'});
 const full=healthy();full.databases.verity.bytes=38*GiB;
 await assert.rejects(ops.requireSpace(env,memory({measurements:full}).deps),{code:'LOCAL_STORAGE_BLOCKED'});
 assert.equal((await ops.requireSpace(env,memory().deps)).canIngest,true);
});
test('retention preview uses UTC day boundaries, protects favorites and never writes to either database',async()=>{
 const f=fixture(),preview=await ops.retentionPreview(env,{reference:'2026-12-10T18:35:12.000Z'},f.deps);
 assert.equal(preview.mode,'preview');assert.equal(preview.cutoff,'2026-11-10T00:00:00.000Z');assert.equal(preview.eligibleArticles,3);assert.equal(preview.protectedFavorites,1);assert.equal(preview.policy.keepFavorites,true);assert.match(preview.previewId,/^[a-f0-9]{64}$/);
 const sqlCalls=f.calls.filter(a=>a.includes('psql'));assert.equal(sqlCalls.length,1);assert.ok(sqlCalls[0].includes(settings.TARGETS.verity.container));assert.ok(!sqlCalls[0].includes(settings.TARGETS.mba.container));
 const sql=sqlCalls[0][sqlCalls[0].length-1];assert.match(sql,/BEGIN READ ONLY/);assert.match(sql,/NOT EXISTS/);assert.doesNotMatch(sql,/\b(?:DELETE|UPDATE|TRUNCATE|DROP|VACUUM)\b/i);
 assert.equal(f.writes.length,1);assert.equal(f.writes[0].file,path.win32.join(location.root,'retention-preview.json'));assert.ok(!Object.hasOwn(preview,'candidateHash'));
 const second=await ops.retentionPreview(env,{reference:'2026-12-10T23:59:59.000Z'},fixture().deps);assert.equal(second.previewId,preview.previewId);
 const changed=await ops.retentionPreview(env,{reference:'2026-12-10T18:35:12.000Z'},fixture({preview:{candidateHash:'b'.repeat(32)}}).deps);assert.notEqual(changed.previewId,preview.previewId);
});
test('retention preview remains preview under explicit apply policy and rejects inconsistent or ambiguous data',async()=>{
 const f=fixture();f.deps.readPolicy=()=>({...DEFAULT_POLICY,retentionMode:'apply'});assert.equal((await ops.retentionPreview(env,{reference:new Date('2026-12-10T00:00:00Z')},f.deps)).mode,'preview');
 await assert.rejects(ops.retentionPreview(env,{reference:'2026-12-10'},fixture().deps),/UTC/);
 for(const preview of [{eligibleArticles:4},{days:[{day:'2026-11-10',count:3}]},{days:[{day:'2026-10-01',count:1},{day:'2026-10-01',count:2}]},{owner:'other'}])await assert.rejects(ops.retentionPreview(env,{reference:'2026-12-10T00:00:00.000Z'},fixture({preview}).deps));
});


test('measure accepts BusyBox reporting an alias mount for the same queried filesystem',async()=>{
 const f=fixture({df:'Filesystem 1-blocks Used Available Capacity Mounted on\n/dev/sde 107374182400 1073741824 106300440576 1% /etc/hostname'});
 const measured=await ops.measure(env,f.deps);
 assert.equal(measured.filesystems[0].freeBytes,106300440576);
 assert.equal(measured.filesystems[1].freeBytes,106300440576);
});
