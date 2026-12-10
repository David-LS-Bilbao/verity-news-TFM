// Owned local backup tests: no Docker daemon, database or external provider is contacted.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const backup=require('../../tools/local/backup.cjs');
const SOURCE=backup.TARGETS.filter(t=>t.project==='verity-v2-uat');
const DEST=backup.TARGETS.filter(t=>t.project==='verity-v2-local');
const FP={version:'postgres-row-json-md5/v1',tables:{articles:{count:'3',hash:'a'.repeat(32)},_prisma_migrations:{count:'2',hash:'b'.repeat(32)}}};
const BINARY=Buffer.from([80,71,68,77,80,0,255,128,13,10,26,0]);
function temporary(t){const root=fs.mkdtempSync(path.join(os.tmpdir(),'verity-local-backup-test-'));t.after(()=>{const real=fs.realpathSync(root),parent=fs.realpathSync(os.tmpdir());assert.ok(real.startsWith(parent+path.sep));assert.ok(path.basename(real).startsWith('verity-local-backup-test-'));fs.rmSync(real,{recursive:true,force:true});});return root;}
function command(target,overrides={}){return async args=>{
 if(args[0]==='context')return overrides.endpoint||'npipe:////./pipe/dockerDesktopLinuxEngine';
 if(args.includes('info'))return overrides.os||'linux';
 if(args.includes('inspect'))return JSON.stringify({name:'/'+target.container,project:overrides.project||target.project,running:overrides.running??true});
 const sql=args.at(-1);
 if(sql.includes('SELECT count(*) FROM pg_tables'))return String(overrides.tables??0);
 if(sql.includes('json_agg(tablename'))return '["articles","_prisma_migrations"]';
 if(sql.startsWith('BEGIN ISOLATION'))return JSON.stringify({table:'articles',...FP.tables.articles})+'\n'+JSON.stringify({table:'_prisma_migrations',...FP.tables._prisma_migrations});
 throw Error('Unexpected mocked command');
};}
const synthetic={fingerprint:async()=>structuredClone(FP),dump:async(t,file)=>fs.writeFileSync(file,BINARY,{flag:'wx'})};
async function fixture(directory,kind='daily',pinned=false){return backup.createBackup({targets:SOURCE,directory,kind,pinned},synthetic);}

test('known targets are exact and source UAT is never a restoration destination',async()=>{
 for(const field of ['container','project','user','database','module'])assert.throws(()=>backup.target({...SOURCE[0],[field]:'production'}));
 let calls=0;await assert.rejects(backup.restoreEmpty(SOURCE[0],'irrelevant',{execute:async()=>{calls++;}}),/original UAT/);assert.equal(calls,0);
});
test('Docker transport is local Linux and container ownership must match',async()=>{
 await backup.assertOwned(SOURCE[0],{execute:command(SOURCE[0])});
 for(const change of [{endpoint:'tcp://remote.invalid:2376'},{os:'windows'},{project:'another-project'},{running:false}])await assert.rejects(backup.assertOwned(SOURCE[0],{execute:command(SOURCE[0],change)}));
});
test('Docker subprocess environment excludes provider, auth, proxy and endpoint injection',()=>{
 const env=backup.safeEnvironment({PATH:'fixture',SYSTEMROOT:'fixture',GEMINI_API_KEY:'private',FIREBASE_PRIVATE_KEY:'private',DOCKER_HOST:'tcp://remote',DOCKER_CONTEXT:'remote',NODE_OPTIONS:'--require injected',HTTP_PROXY:'private'});
 assert.deepEqual(env,{PATH:'fixture',SYSTEMROOT:'fixture'});
});
test('fingerprints contain counts and hashes only, including migration history',async()=>{
 const actual=await backup.fingerprint(SOURCE[0],{execute:command(SOURCE[0])});assert.deepEqual(actual,FP);assert.throws(()=>backup.quote('articles;DROP TABLE users'));
});
test('binary dump preserves non-text bytes and refuses overwriting an archive',async t=>{
 const directory=temporary(t),file=path.join(directory,'verity.dump');let spawned;
 const fakeSpawn=(exe,args,options)=>{spawned={exe,args,options};return cp.spawn(process.execPath,['-e','process.stdout.write(Buffer.from('+JSON.stringify([...BINARY])+'))'],options);};
 await backup.dump(SOURCE[0],file,{execute:command(SOURCE[0]),spawn:fakeSpawn});assert.deepEqual(fs.readFileSync(file),BINARY);
 assert.equal(spawned.exe,'docker');assert.ok(spawned.args.includes('--format=custom'));assert.ok(spawned.args.includes('--host'));assert.equal(spawned.options.windowsHide,true);
 await assert.rejects(backup.dump(SOURCE[0],file,{execute:command(SOURCE[0]),spawn:()=>assert.fail('Must not overwrite')}));
});
test('failed binary dump leaves no completed archive',async t=>{
 const directory=temporary(t),file=path.join(directory,'verity.dump');
 await assert.rejects(backup.dump(SOURCE[0],file,{execute:command(SOURCE[0]),spawn:(exe,args,options)=>cp.spawn(process.execPath,['-e',"process.stdout.write('PGDMP');process.exitCode=7"],options)}));
 assert.equal(fs.existsSync(file),false);assert.deepEqual(fs.readdirSync(directory),[]);
});
test('restore requires an empty schema and transfers archive bytes on stdin without clean',async t=>{
 const directory=temporary(t),file=path.join(directory,'verity.dump'),received=path.join(directory,'received.bin');fs.writeFileSync(file,BINARY);
 let calls=0;await assert.rejects(backup.restoreEmpty(DEST[0],file,{execute:command(DEST[0],{tables:1}),spawn:()=>{calls++;}}),/empty/);assert.equal(calls,0);
 await backup.restoreEmpty(DEST[0],file,{execute:command(DEST[0]),spawn:(exe,args,options)=>{assert.ok(args.includes('--exit-on-error'));assert.ok(!args.includes('--clean'));return cp.spawn(process.execPath,['-e',"const fs=require('node:fs'),a=[];process.stdin.on('data',x=>a.push(x));process.stdin.on('end',()=>fs.writeFileSync("+JSON.stringify(received)+",Buffer.concat(a)));"],options);}});
 assert.deepEqual(fs.readFileSync(received),BINARY);
});
test('paired backups record safe manifests but pg_dump alone is not verification',async t=>{
 const root=temporary(t),manifest=await fixture(root,'migration',true);assert.equal(manifest.verified,false);assert.equal(manifest.pinned,true);assert.ok(fs.existsSync(manifest.manifestFile));
 const verified=await backup.verifyFiles(manifest);assert.equal(verified.files.verity.bytes,BINARY.length);assert.equal(verified.files.verity.sha256.length,64);assert.deepEqual(verified.files.mba.fingerprint,FP);
 await assert.rejects(backup.markVerified(manifest.manifestFile),/restored/);assert.equal(JSON.parse(fs.readFileSync(manifest.manifestFile)).verified,false);
});
test('a changed source is not published as a successful backup',async t=>{
 let calls=0;const root=temporary(t);await assert.rejects(backup.createBackup({targets:SOURCE,directory:root},{...synthetic,fingerprint:async()=>++calls===1?FP:{...FP,tables:{}}}),/Source changed/);
 const folder=path.join(root,fs.readdirSync(root)[0]);assert.equal(fs.existsSync(path.join(folder,'manifest.json')),false);
});
test('archive corruption and manifest traversal are rejected',async t=>{
 const manifest=await fixture(temporary(t));
 await assert.rejects(backup.verifyFiles({...manifest,files:{...manifest.files,verity:{...manifest.files.verity,file:'../outside.dump'}}}));
 fs.appendFileSync(path.join(manifest.directory,'mba.dump'),'modified');await assert.rejects(backup.verifyFiles(manifest),/integrity/);
});
test('verification proves both restored table fingerprints rather than trusting a flag',async t=>{
 const manifest=await fixture(temporary(t));
 await assert.rejects(backup.markVerified(manifest.manifestFile,DEST,{fingerprint:async()=>({version:FP.version,tables:{}})}),/differs/);
 assert.equal(JSON.parse(fs.readFileSync(manifest.manifestFile)).verified,false);
 const result=await backup.markVerified(manifest.manifestFile,DEST,{fingerprint:async()=>structuredClone(FP)});assert.equal(result.verified,true);assert.equal(result.verification.method,'full-public-table-fingerprint-after-restore');
});
test('rotation keeps pinned archives and never deletes the latest verified copy',async t=>{
 const root=temporary(t),archives=[];
 for(let i=0;i<4;i++){const m=await fixture(root,'daily',i===0);m.createdAt=new Date(Date.UTC(2026,0,i+1)).toISOString();fs.writeFileSync(m.manifestFile,JSON.stringify(m));await backup.markVerified(m.manifestFile,DEST,{fingerprint:async()=>structuredClone(FP)});archives.push(m);}
 const unverified=await fixture(root);const result=await backup.rotate(root,{daily:1,weekly:1});assert.equal(result.removed.length,2);assert.ok(fs.existsSync(archives[0].manifestFile));assert.ok(fs.existsSync(archives[3].manifestFile));assert.ok(fs.existsSync(unverified.manifestFile));
});
test('rotation refuses unrecognized files rather than recursively deleting a directory',async t=>{
 const root=temporary(t),first=await fixture(root),second=await fixture(root);first.createdAt='2020-01-01T00:00:00.000Z';fs.writeFileSync(first.manifestFile,JSON.stringify(first));
 for(const m of [first,second])await backup.markVerified(m.manifestFile,DEST,{fingerprint:async()=>structuredClone(FP)});
 fs.writeFileSync(path.join(first.directory,'unrecognized.txt'),'keep');await assert.rejects(backup.rotate(root,{daily:1,weekly:1}),/Unrecognized/);assert.ok(fs.existsSync(first.manifestFile));
});
