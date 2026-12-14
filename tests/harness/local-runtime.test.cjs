// No database, Firebase or provider calls; explicit local process and volume guards.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const docker=require('../../tools/local/docker.cjs'),runtime=require('../../tools/local/runtime.cjs'),settings=require('../../tools/local/settings.cjs'),server=require('../../tools/uat/server.cjs');
const secret='a'.repeat(64),id='00000000-0000-4000-8000-000000000001';
const url=settings.urls({databases:{verity:{password:secret},mba:{password:secret}}}).verity;
const env={...process.env,DATABASE_URL:url,DIRECT_URL:url,DATABASE_URL_UNPOOLED:url,VERITY_LOCAL_PERSISTENT:'true',VERITY_UAT_OFFLINE_AI:'true',VERITY_UAT_LIVE_RSS:'true',VERITY_UAT_SESSION:id,VERITY_SEMANTIC_MODE:'off',VERITY_AI_ENABLED:'false',VERITY_BACKGROUND_JOBS_ENABLED:'false',VERITY_VECTOR_BOOTSTRAP_ENABLED:'false',VERITY_PRICING_BOOTSTRAP_ENABLED:'false',MBA_PRICING_BOOTSTRAP_ENABLED:'false',BIAS_AI_PROVIDER:'disabled',FIREBASE_PROJECT_ID:'verity-news-staging-768c7',GEMINI_API_KEY:'',GOOGLE_API_KEY:'',JINA_API_KEY:'',VERITY_LOCAL_AI_TEST_BUDGET:undefined};
for(const key of ['INTEGRATION_DATABASE_DISPOSABLE','VERITY_TEST_DATABASE_URL','MBA_TEST_DATABASE_URL'])delete env[key];
test('persistent runtime is accepted only with its dedicated DB and disabled providers',()=>{
 assert.equal(server.configuration('verity',env).url,url);
 assert.throws(()=>server.configuration('verity',{...env,DATABASE_URL:url.replace('55434','55432')}));
 assert.throws(()=>server.configuration('verity',{...env,INTEGRATION_DATABASE_DISPOSABLE:'1'}));
 assert.throws(()=>server.configuration('verity',{...env,GEMINI_API_KEY:'forbidden'}));
});
test('persistent RSS worker receives local DB but no inherited Firebase, provider or shell injection secrets',()=>{
 const prepared=runtime.workerEnvironment({...env,FIREBASE_PRIVATE_KEY:'fixture',ADMIN_API_SECRET:'fixture',GEMINI_API_KEY:'fixture',JINA_API_KEY:'fixture',OPENAI_API_KEY:'fixture',NODE_OPTIONS:'--require fixture',HTTP_PROXY:'fixture'},id);
 assert.equal(prepared.DATABASE_URL,url);assert.equal(prepared.INTEGRATION_DATABASE_DISPOSABLE,undefined);
 for(const key of ['FIREBASE_PRIVATE_KEY','ADMIN_API_SECRET','GEMINI_API_KEY','JINA_API_KEY','OPENAI_API_KEY','NODE_OPTIONS','HTTP_PROXY'])assert.ok(!prepared[key],key);
});
test('Docker mutations reject remote contexts before running a command',async()=>{
 const calls=[];await assert.rejects(docker.command(['volume','create','fixture'],{execute:async(exe,args)=>{calls.push(args);return 'tcp://remote.invalid:2376';}}),/Local Docker/);assert.equal(calls.length,1);
});
test('Docker commands pin the inspected local endpoint and sanitize overrides',async()=>{
 const calls=[],endpoint='npipe:////./pipe/dockerDesktopLinuxEngine';
 const value=await docker.command(['ps'],{env:{...process.env,DOCKER_HOST:'tcp://remote.invalid',NODE_OPTIONS:'fixture'},execute:async(exe,args,options)=>{calls.push({args,env:options.env});return args[0]==='context'?endpoint:args.includes('info')?'linux':'fixture';}});
 assert.equal(value,'fixture');assert.deepEqual(calls[2].args,['--host',endpoint,'ps']);assert.ok(!calls[2].env.DOCKER_HOST&&!calls[2].env.NODE_OPTIONS);
});
test('persistent startup verifies exact named volume mounts and their ownership labels',async()=>{
 const run=async args=>JSON.stringify(args[0]==='inspect'?[{Destination:'/var/lib/postgresql/data',Type:'volume',Name:args.at(-1).includes('verity-db')?'verity-v2-local-verity-data':'verity-v2-local-mba-data',RW:true}]:{'com.verity.profile':settings.PROFILE,'com.verity.owner':settings.PROJECT,'com.verity.persistent':'true'});
 assert.equal(await docker.assertPersistentData(run),true);
 await assert.rejects(docker.assertPersistentData(async()=>JSON.stringify([{Destination:'/var/lib/postgresql/data',Type:'tmpfs',Name:'',RW:true}])),/volume identity/);
});
test('persistent profile serializes RSS and backups and recovers only owned stale locks',async()=>{
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'verity-local-lock-')),testEnv={...process.env,LOCALAPPDATA:base},location=settings.paths(testEnv);fs.mkdirSync(location.root);
 const locks=require('../../tools/local/locks.cjs');const events=[];let release;
 try{
  const a=locks.withWriter('rss',async()=>{events.push('rss');await new Promise(r=>release=r);},testEnv);
  while(!release)await new Promise(r=>setTimeout(r,1));await assert.rejects(locks.withWriter('rss',async()=>assert.fail('busy manual writer must not run'),testEnv,{wait:false}),{code:'RSS_BUSY'});
  const b=locks.withWriter('backup',async()=>events.push('backup'),testEnv);release();await Promise.all([a,b]);assert.deepEqual(events,['rss','backup']);
  fs.writeFileSync(path.join(location.root,'maintenance.json'),'{}');await assert.rejects(locks.withWriter('rss',async()=>assert.fail('must not run'),testEnv),/maintenance/);fs.unlinkSync(path.join(location.root,'maintenance.json'));
 }finally{
  assert.equal(path.dirname(location.root),base);assert.equal(path.dirname(base),fs.realpathSync(os.tmpdir()));
  for(const name of ['writer.lock','maintenance.json']){const file=path.join(location.root,name);if(fs.existsSync(file))fs.unlinkSync(file);}fs.rmdirSync(location.root);fs.rmdirSync(base);
 }
});
