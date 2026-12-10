"use strict";
const test=require('node:test'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process'),path=require('node:path'),{EventEmitter}=require('node:events');
const server=require('../../tools/uat/server.cjs');
const model='https://generativelanguage.googleapis.com/v1beta/models/';
function environment(kind='verity'){return{INTEGRATION_DATABASE_DISPOSABLE:'1',VERITY_TEST_DATABASE_URL:'postgresql://fixture@127.0.0.1:55432/verity_news_integration_test?schema=public',MBA_TEST_DATABASE_URL:'postgresql://fixture@127.0.0.1:55433/media_bias_atlas_integration_test?schema=public',FIREBASE_PROJECT_ID:'verity-news-staging-768c7',VERITY_AI_ENABLED:'false',BIAS_AI_PROVIDER:'disabled',VERITY_BACKGROUND_JOBS_ENABLED:'false',VERITY_VECTOR_BOOTSTRAP_ENABLED:'false',VERITY_PRICING_BOOTSTRAP_ENABLED:'false',MBA_PRICING_BOOTSTRAP_ENABLED:'false',VERITY_SEMANTIC_MODE:'parallel',VERITY_LOCAL_AI_TEST_BUDGET:'verity-v2-tests-2026-11-13-eur4',GEMINI_API_KEY:kind==='verity'?'fixture-injected-key':''};}
test('default UAT plan prints without importing application, connecting or starting a service',()=>{const plan=server.plan();assert.equal(plan.defaultConnects,false);assert.equal(plan.legacyAI,false);assert.deepEqual(plan.ports,{verity:3160,mba:3162});const result=spawnSync(process.execPath,[path.resolve(__dirname,'../../tools/uat/server.cjs')],{encoding:'utf8',timeout:5000,env:{PATH:process.env.PATH}});assert.equal(result.status,0);assert.equal(JSON.parse(result.stdout).defaultConnects,false);});
test('RAG network policy allows only the two exact POST model operations and official auth endpoints',()=>{
 for(const endpoint of ['gemini-embedding-001:embedContent','gemini-2.5-flash-lite:generateContent']){assert.equal(server.allowedOutbound(model+endpoint,{method:'POST'},{rag:true}),true);assert.equal(server.allowedOutbound(model+endpoint,{method:'GET'},{rag:true}),false);assert.equal(server.allowedOutbound(model+endpoint,{method:'POST'},{rag:false}),false);}
 assert.equal(server.allowedOutbound('https://oauth2.googleapis.com/token',{method:'POST'}),true);assert.equal(server.allowedOutbound('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'),true);
 for(const url of [model+'gemini-2.5-flash:generateContent',model+'text-embedding-004:embedContent',model+'gemini-embedding-001:batchEmbedContents',model+'gemini-2.5-flash-lite:generateContent?key=unsafe',model+'gemini-2.5-flash-lite:generateContent#fragment',model+'gemini-2.5-flash-lite%3AgenerateContent',model+'gemini-2.5-flash-lite:generateContent/',model.replace('https:','http:')+'gemini-embedding-001:embedContent','https://generativelanguage.googleapis.com.evil.invalid/v1beta/models/gemini-embedding-001:embedContent','https://user:secret@generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent','https://generativelanguage.googleapis.com:444/v1beta/models/gemini-embedding-001:embedContent','https://r.jina.ai/https://example.invalid','https://feed.example.invalid/rss','http://127.0.0.1:3160/api/ingest/trigger','http://localhost:3162/health'])assert.equal(server.allowedOutbound(url,{method:'POST'},{rag:true}),false,url);
});
for(const [name,change]of [['master legacy enabled',{VERITY_AI_ENABLED:'true'}],['production Firebase',{FIREBASE_PROJECT_ID:'production'}],['missing disposable',{INTEGRATION_DATABASE_DISPOSABLE:'0'}],['remote DB',{VERITY_TEST_DATABASE_URL:'postgresql://fixture@remote.invalid:55432/verity_news_integration_test'}],['missing campaign',{VERITY_LOCAL_AI_TEST_BUDGET:undefined}],['wrong campaign',{VERITY_LOCAL_AI_TEST_BUDGET:'closed-old-permission'}],['missing key',{GEMINI_API_KEY:''}],['invalid mode',{VERITY_SEMANTIC_MODE:'legacy'}],['jobs enabled',{VERITY_BACKGROUND_JOBS_ENABLED:'true'}],['pricing enabled',{MBA_PRICING_BOOTSTRAP_ENABLED:'true'}],['legacy reader key',{JINA_API_KEY:'fixture-forbidden'}],['legacy Google key',{GOOGLE_API_KEY:'fixture-forbidden'}]])test('start refuses '+name+' before module import or network installation',async()=>{
 let imports=0;const original=globalThis.fetch;await assert.rejects(server.start('verity',{...environment(),...change},{loadApplication:()=>{imports++;},manageSignals:false}));assert.equal(imports,0);assert.equal(globalThis.fetch,original);
});
test('MBA cannot carry a paid key and database conflicts fail closed',()=>{assert.throws(()=>server.configuration('mba',{...environment('mba'),GEMINI_API_KEY:'fixture-forbidden'}));assert.throws(()=>server.configuration('verity',{...environment(),DATABASE_URL:'postgresql://fixture@127.0.0.1:5432/production'}));assert.throws(()=>server.configuration('invalid',environment()));});
test('network wrappers retain exact approved destinations, force redirect:error and reject Node destination overrides',async()=>{
 const originalFetch=globalThis.fetch,https=require('node:https'),originalRequest=https.request,calls=[];
 globalThis.fetch=async(input,options)=>{calls.push({input,options});return new Response('{}');};https.request=function(...args){calls.push({node:args});return 'synthetic-request';};
 const guard=server.networkGuard({rag:true});
 try{await fetch(model+'gemini-embedding-001:embedContent',{method:'POST',redirect:'follow'});assert.equal(calls[0].options.redirect,'error');await fetch(new Request(model+'gemini-2.5-flash-lite:generateContent',{method:'POST',body:'{}'}));
  assert.throws(()=>fetch(model+'gemini-2.5-flash:generateContent',{method:'POST'}),/blocked/);assert.equal(https.request('https://oauth2.googleapis.com/token',{method:'POST'}),'synthetic-request');
  assert.throws(()=>https.request('https://oauth2.googleapis.com/token',{hostname:'evil.invalid'}),/override blocked/);assert.throws(()=>https.request({hostname:'oauth2.googleapis.com',path:'/token',method:'POST',socketPath:'fixture-socket'}),/override blocked/);
  assert.deepEqual(guard.state,{authRequests:1,ragEmbeddingRequests:1,ragGenerationRequests:1,blockedRequests:3});assert.equal(calls.length,3);
 }finally{guard.restore();globalThis.fetch=originalFetch;https.request=originalRequest;}
});
for(const kind of ['verity','mba'])test('mocked '+kind+' start binds loopback only, exposes safe counters and disconnects once without DB or listening',async()=>{
 const env=environment(kind),original=globalThis.fetch;let loaded=0,disconnected=0,closed=0,handler;
 const httpServer=new EventEmitter();httpServer.listen=(port,host,ready)=>{assert.equal(port,kind==='verity'?3160:3162);assert.equal(host,'127.0.0.1');ready();};httpServer.close=callback=>{closed++;callback();};
 const runtime=await server.start(kind,env,{manageSignals:false,loadApplication:(actual,prepared)=>{loaded++;assert.equal(actual,kind);assert.equal(prepared.VERITY_AI_ENABLED,'false');assert.equal(prepared.NODE_ENV,'production');return{app:()=>assert.fail('status must not enter application'),disconnect:async()=>{disconnected++;}};},createHttpServer:callback=>{handler=callback;return httpServer;}});
 const headers={},response={setHeader:(key,value)=>headers[key]=value,end:body=>{assert.deepEqual(JSON.parse(body),runtime.network);assert.doesNotMatch(body,/fixture|key|budget|url|private/i);}};handler({url:'/__harness/network'},response);assert.equal(headers['Cache-Control'],'no-store');assert.equal(loaded,1);await runtime.close();await runtime.close();assert.equal(disconnected,1);assert.equal(closed,1);assert.equal(globalThis.fetch,original);
});
test('offline Verity UAT rejects paid capabilities and its network policy blocks model operations',()=>{
 const offline={...environment(),VERITY_UAT_OFFLINE_AI:'true',VERITY_SEMANTIC_MODE:'off',VERITY_LOCAL_AI_TEST_BUDGET:undefined,GEMINI_API_KEY:''};
 const settings=server.configuration('verity',offline);
 assert.equal(settings.rag,false);
 assert.equal(server.allowedOutbound(model+'gemini-embedding-001:embedContent',{method:'POST'},settings),false);
 for(const override of [{VERITY_SEMANTIC_MODE:'parallel'},{GEMINI_API_KEY:'fixture-forbidden'},{VERITY_LOCAL_AI_TEST_BUDGET:'verity-v2-tests-2026-11-13-eur4'}])assert.throws(()=>server.configuration('verity',{...offline,...override}),/Offline UAT/u);
});

test('listen failure restores network wrappers and disconnects the actual injected singleton once',async()=>{
 const original=globalThis.fetch;let disconnected=0;const httpServer=new EventEmitter();httpServer.listen=()=>httpServer.emit('error',Object.assign(Error('fixture failure'),{code:'EADDRINUSE'}));
 await assert.rejects(server.start('verity',environment(),{manageSignals:false,loadApplication:()=>({app:()=>{},disconnect:async()=>{disconnected++;}}),createHttpServer:()=>httpServer}),error=>error.code==='EADDRINUSE'&&error.startupPhase==='listen');assert.equal(disconnected,1);assert.equal(globalThis.fetch,original);
});


test('live RSS requires a session UUID and offline providers, keeping HTTP network guards unchanged',()=>{
 const offline={...environment(),VERITY_UAT_OFFLINE_AI:'true',VERITY_SEMANTIC_MODE:'off',VERITY_LOCAL_AI_TEST_BUDGET:undefined,GEMINI_API_KEY:'',VERITY_UAT_LIVE_RSS:'true',VERITY_UAT_SESSION:'00000000-0000-4000-8000-000000000001'};
 const settings=server.configuration('verity',offline);assert.equal(settings.rag,false);
 assert.equal(server.allowedOutbound('https://feeds.elpais.com/rss',{},settings),false);
 assert.throws(()=>server.configuration('verity',{...offline,VERITY_UAT_SESSION:undefined}));
 assert.throws(()=>server.configuration('verity',{...environment(),VERITY_UAT_LIVE_RSS:'true',VERITY_UAT_SESSION:offline.VERITY_UAT_SESSION}));
 assert.throws(()=>server.configuration('mba',{...offline,MBA_TEST_DATABASE_URL:environment('mba').MBA_TEST_DATABASE_URL}));
});
