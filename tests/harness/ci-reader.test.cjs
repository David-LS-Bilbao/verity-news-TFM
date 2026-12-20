 'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const reader=require('../../tools/ci/reader.cjs');
const snapshot=()=>({version:'mba-reader-snapshot/v1',sha256:'synthetic-hash',tables:[
 'ai_model_pricing','ai_operation_runs','ai_prompt_versions','article_bias_analysis',
 'articles','countries','mba_feed_operations','outlets','rss_feeds',
].map(name=>({name,count:0,sha256:'empty'}))});
const network=()=>({providersDisabled:true,outboundFetchAttempts:0,outboundHttpAttempts:0,outboundHttpsAttempts:0});
const browser=()=>({stats:{expected:5,unexpected:0,flaky:0,skipped:0},errors:[]});
function fake(options={}){
 const calls=[],events=[];let snapshots=0;
 return {calls,events,acquireLock:module=>{assert.equal(module,'mba');events.push('lock');return()=>events.push('unlock');},
  assertFreePort:async port=>{events.push('port:'+port);if(options.portBusy)throw Error('busy');},
  inherited:{PATH:process.env.PATH,GEMINI_API_KEY:'private',NODE_OPTIONS:'--require=bad'},
  execute:async(exe,args,config)=>{
   calls.push({exe,args,config});
   if(args.includes('inspect'))return options.endpoint||'unix:///var/run/docker.sock';
   if(args[0]==='info')return 'linux';
   if(args.includes('ls'))return options.existing===args[0]?'existing':'';
   if(options.fail&&options.fail(args))throw Error('injected');
   if(args.some(a=>a.endsWith('mba-reader-fixture.cjs'))){
    const value=snapshot();if(args.includes('snapshot')&&++snapshots===2&&options.changed)value.sha256='changed';return JSON.stringify(value);
   }
   return '';
  },
  startServer:env=>{events.push('server-start');assert.equal(env.BIAS_AI_PROVIDER,'disabled');return{exited:()=>false,stop:async()=>{events.push('server-stop');if(options.stopFail)throw Error('stop failed');}};},
  waitReady:async()=>events.push('ready'),network:async()=>options.network||network(),
  io:{claim:()=>events.push('claim'),release:()=>events.push('release'),readBrowser:()=>options.browser||browser(),writeResult:()=>events.push('result')},
 };
}
test('default reader command prints a plan without invoking subprocesses',async()=>{
 const deps=fake(),output=[];deps.write=s=>output.push(JSON.parse(s));
 assert.equal(await reader.main([],deps),0);assert.equal(deps.calls.length,0);assert.equal(deps.events.length,0);
 assert.equal(output[0].project,'verity-ci-reader');
});
test('unknown execution modes fail without subprocesses',async()=>{
 const deps=fake();for(const argv of [['run','extra'],['apply'],['seed'],['../backend']])await assert.rejects(reader.main(argv,deps));
 assert.equal(deps.calls.length,0);
});
test('reader requires full unchanged snapshots, exact browser count and no network attempts',()=>{
 const value=snapshot();assert.equal(reader.verifyEvidence(value,value,network(),browser()).browserTests,5);
 for(const after of [{...value,sha256:'changed'},{...value,tables:[]}])assert.throws(()=>reader.verifyEvidence(value,after,network(),browser()));
 for(const key of ['outboundFetchAttempts','outboundHttpAttempts','outboundHttpsAttempts'])assert.throws(()=>reader.verifyEvidence(value,value,{...network(),[key]:1},browser()));
 assert.throws(()=>reader.verifyEvidence(value,value,{...network(),providersDisabled:false},browser()));
 for(const stats of [{expected:4},{unexpected:1},{flaky:1},{skipped:1}])assert.throws(()=>reader.verifyEvidence(value,value,network(),{stats:{...browser().stats,...stats}}));
});
test('reader rejects incomplete or substituted tables even when both snapshots agree',()=>{
 for(const substitute of [null,'outlets','unexpected_table']){
  const value=snapshot();
  const index=value.tables.findIndex(t=>t.name==='mba_feed_operations');
  if(substitute)value.tables[index].name=substitute;
  else value.tables.splice(index,1);
  assert.throws(()=>reader.verifyEvidence(value,value,network(),browser()),/schema/);
 }
});
test('reading the directory must leave the MBA feed operation history unchanged',()=>{
 const after=snapshot();
 after.tables.find(t=>t.name==='mba_feed_operations').sha256='changed';
 assert.throws(()=>reader.verifyEvidence(snapshot(),after,network(),browser()),/database changed/);
});
test('remote Docker, existing project and occupied ports never start or remove resources',async()=>{
 for(const options of [{endpoint:'ssh://host'},{existing:'container'},{existing:'network'},{existing:'volume'},{portBusy:true}]){
  const deps=fake(options);await assert.rejects(reader.run(deps));
  assert.equal(deps.calls.some(c=>c.args.includes('up')||c.args.includes('down')),false);assert.equal(deps.events.includes('claim'),false);
  assert.equal(deps.events.at(-1),'unlock');
 }
});
test('successful reader cycle uses separate project, exact configuration and cleans all owned resources',async()=>{
 const deps=fake();const result=await reader.run(deps);
 assert.equal(result.cleanup,'completed');assert.equal(result.apiResponsesMocked,false);
 assert.equal(deps.events.includes('port:55433'),true);assert.equal(deps.events.includes('port:3142'),true);assert.equal(deps.events.includes('port:3144'),true);
 const start=deps.calls.find(c=>c.args.includes('up'));assert.equal(start.args.at(-1),'mba-test-db');assert.ok(start.args.includes('verity-ci-reader'));
 const pw=deps.calls.find(c=>c.args.includes('--config=playwright.media-atlas.integration.config.ts'));assert.ok(pw);
 assert.ok(pw.args.includes('--reporter=list,json'));assert.equal(pw.config.env.GEMINI_API_KEY,'');assert.equal(pw.config.env.NODE_OPTIONS,undefined);
 assert.match(pw.config.env.DATABASE_URL,/127\.0\.0\.1:55433/);assert.ok(deps.calls.at(-1).args.includes('down'));
 assert.deepEqual(deps.events.slice(-4),['server-stop','release','result','unlock']);
});
test('partial startup and migration failures still remove only owned compose resources',async()=>{
 for(const fail of [a=>a.includes('up'),a=>a.some(v=>v.endsWith('prepare-databases.cjs'))]){
  const deps=fake({fail});await assert.rejects(reader.run(deps));assert.ok(deps.calls.at(-1).args.includes('down'));
  assert.equal(deps.events.includes('server-start'),false);assert.equal(deps.events.includes('release'),true);
 }
});
test('browser, snapshot or provider failures stop server and clean database',async()=>{
 for(const options of [{fail:a=>a.includes('--config=playwright.media-atlas.integration.config.ts')},{changed:true},{network:{...network(),outboundHttpsAttempts:1}},{browser:{stats:{...browser().stats,expected:4}}}]){
  const deps=fake(options);await assert.rejects(reader.run(deps));assert.equal(deps.events.includes('server-stop'),true);
  assert.ok(deps.calls.at(-1).args.includes('down'));assert.equal(deps.events.includes('result'),false);
 }
});
test('server shutdown failure still attempts database cleanup and fails the gate',async()=>{
 const deps=fake({stopFail:true});await assert.rejects(reader.run(deps));assert.ok(deps.calls.at(-1).args.includes('down'));assert.equal(deps.events.includes('result'),false);
});
test('cleanup failure preserves ownership marker for emergency cleanup',async()=>{
 const deps=fake({fail:a=>a.includes('down')});await assert.rejects(reader.run(deps));assert.equal(deps.events.includes('release'),false);assert.equal(deps.events.at(-1),'unlock');
});
test('cancellation signal is not reused for mandatory cleanup',async()=>{
 const controller=new AbortController(),deps=fake();deps.signal=controller.signal;
 await reader.run(deps);assert.equal(deps.calls[0].config.signal,controller.signal);assert.equal(deps.calls.at(-1).config.signal,undefined);
});
test('readiness refuses early server exit and cancellation',async()=>{
 await assert.rejects(reader.waitReady({exited:()=>true},undefined,()=>assert.fail('no HTTP after exit')));
 const controller=new AbortController();controller.abort();await assert.rejects(reader.waitReady({exited:()=>false},controller.signal,()=>assert.fail('no HTTP after abort')));
});
