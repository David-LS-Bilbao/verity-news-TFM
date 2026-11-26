'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {ENDPOINT,EXPIRES_BEFORE,LIMITS,plan,createTransport}=require('../../tools/real-sources/analysis-transport.cjs');
const {microsEurReservation}=require('../../tools/test-budget/guard.cjs');
const SETTINGS={runId:'offline-pilot',planHash:'a'.repeat(64)};
const secret='private-test-header-not-for-output';
function options(body={contents:[{role:'user',parts:[{text:'Public article text'}]}],generationConfig:{maxOutputTokens:8192,thinkingConfig:{thinkingBudget:1000}}}){return{method:'POST',headers:{'content-type':'application/json','x-goog-api-key':secret},body:JSON.stringify(body)};}
function fixture(extra={}){const events=[],reservations=[],seen=extra.seen??new Set();const budget={async dispatch(input,run){if(seen.has(input.attemptId))throw Error(secret);seen.add(input.attemptId);events.push('reserve');reservations.push(input);return run();}};
 const fetch=extra.fetch??(async()=>{events.push('fetch');return new Response('{"candidates":[]}');});
 const transport=createTransport({...SETTINGS,...extra.settings},{budget:extra.budget??budget,fetch,now:extra.now??(()=>Date.parse('2026-11-14T00:00:00Z'))});return{transport,events,reservations,seen};}

test('default plan is inert and cannot expand the immutable campaign/run ceilings',()=>{assert.equal(plan().defaultConnects,false);assert.equal(plan().limits.subcapMicrosEUR,500000);assert.throws(()=>createTransport({...SETTINGS,maxCalls:13}),/invalid_limits/);assert.throws(()=>createTransport({...SETTINGS,subcapMicrosEUR:500001}),/invalid_limits/);});
test('reserves before provider dispatch and forces bounded, non-grounded text generation',async()=>{let sent;const f=fixture({fetch:async(url,init)=>{assert.equal(f.events[0],'reserve');sent={url,init};return new Response('{"candidates":[]}');}});const response=await f.transport.fetch(ENDPOINT,options());assert.deepEqual(await response.json(),{candidates:[]});assert.equal(sent.url,ENDPOINT);assert.equal(sent.init.redirect,'error');const body=JSON.parse(sent.init.body);assert.equal(body.generationConfig.maxOutputTokens,4096);assert.equal(body.generationConfig.candidateCount,1);assert.deepEqual(body.generationConfig.thinkingConfig,{thinkingBudget:0,includeThoughts:false});assert.equal(sent.init.headers.get('x-goog-api-key'),secret);assert.equal(f.reservations.length,1);assert.ok(!JSON.stringify(f.reservations).includes(secret));assert.equal(f.reservations[0].requestHash,createHash('sha256').update(ENDPOINT+'\n'+sent.init.body).digest('hex'));});
test('reservation uses conservative UTF8 bytes, overhead and entire output bound',async()=>{const f=fixture();await f.transport.fetch(ENDPOINT,options({contents:[{role:'user',parts:[{text:'á🙂'}]}],generationConfig:{maxOutputTokens:300}}));assert.equal(f.reservations[0].reservationMicrosEUR,microsEurReservation(6+1024+(300+1024)*5));});
for(const url of ['http://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent','https://example.com/v1beta/models/gemini-2.5-flash:generateContent',ENDPOINT+'?key='+secret,ENDPOINT+'#fragment',ENDPOINT.replace('gemini-2.5-flash','gemini-embedding-001'),ENDPOINT.replace('generateContent','streamGenerateContent'),'http://127.0.0.1:3160'])test('rejects an unapproved destination before reservation: '+url.replace(secret,'redacted'),async()=>{const f=fixture();await assert.rejects(f.transport.fetch(url,options()),/destination/);assert.equal(f.events.length,0);});
const invalidBodies=[{contents:[{role:'user',parts:[{inlineData:{mimeType:'image/png',data:'fake'}}]}]},{contents:[{role:'model',parts:[{text:'answer'}]}]},{contents:[{role:'user',parts:[{text:'a'}]}],tools:[{googleSearch:{}}]},{contents:[{role:'user',parts:[{text:'a'}]}],systemInstruction:{parts:[{text:'system'}]}},{contents:[{role:'user',parts:[{text:'a'}]}],generationConfig:{candidateCount:2}},{contents:[{role:'user',parts:[{text:'a'}]}],generationConfig:{responseSchema:{type:'OBJECT'}}},{contents:[{role:'user',parts:[{text:'a'}]}],safetySettings:[{category:'custom',threshold:'fake'}]},{contents:[{role:'user',parts:[{text:'a'}]}],generationConfig:{temperature:'text'}},{contents:[{role:'user',parts:[{text:'á'.repeat(32001)}]}]}];
invalidBodies.forEach((body,index)=>test('rejects incompatible or unbounded request before provider '+index,async()=>{const f=fixture();await assert.rejects(f.transport.fetch(ENDPOINT,options(body)),/Analysis pilot refused/);assert.equal(f.reservations.length,0);}));
test('malformed headers and network errors cannot leak private provider values',async()=>{const f=fixture();await assert.rejects(f.transport.fetch(ENDPOINT,{...options(),headers:{'content-type':'application/json','x-goog-api-key':'key\n'+secret}}),error=>!error.message.includes(secret)&&/request_shape/.test(error.message));const bad=fixture({fetch:async()=>{throw Error('provider '+secret);}});await assert.rejects(bad.transport.fetch(ENDPOINT,options()),error=>!error.message.includes(secret)&&/request_or_accounting_failed/.test(error.message));assert.equal(bad.transport.inspect().stopped,true);});
test('a canonical budget refusal occurs before network and stops any SDK retry',async()=>{let calls=0;const f=fixture({budget:{dispatch:async()=>{throw Error(secret);}},fetch:async()=>{calls++;return new Response('{}');}});await assert.rejects(f.transport.fetch(ENDPOINT,options()),/accounting_failed/);await assert.rejects(f.transport.fetch(ENDPOINT,options()),/stopped/);assert.equal(calls,0);});
test('identical run IDs cannot replay a consumed first attempt, even with a changed plan hash',async()=>{const seen=new Set(),a=fixture({seen}),b=fixture({seen,settings:{planHash:'b'.repeat(64)}});await a.transport.fetch(ENDPOINT,options());await assert.rejects(b.transport.fetch(ENDPOINT,options()),/accounting_failed/);assert.equal(b.events.length,0);});
test('SDK repair attempts consume distinct reservations and respect max calls',async()=>{const f=fixture({settings:{maxCalls:2}});await f.transport.fetch(ENDPOINT,options());await f.transport.fetch(ENDPOINT,options());assert.notEqual(f.reservations[0].attemptId,f.reservations[1].attemptId);await assert.rejects(f.transport.fetch(ENDPOINT,options()),/run_cap/);assert.equal(f.reservations.length,2);});
test('run monetary subcap cannot be exceeded, including by another retry',async()=>{const f=fixture({settings:{subcapMicrosEUR:40000}});await f.transport.fetch(ENDPOINT,options());await assert.rejects(f.transport.fetch(ENDPOINT,options()),/run_cap/);assert.equal(f.reservations.length,1);assert.ok(f.transport.inspect().reservedMicrosEUR<=40000);});
test('concurrent requests cannot race run caps or reservations',async()=>{let release;const f=fixture({fetch:()=>new Promise(resolve=>{release=()=>resolve(new Response('{}'));})});const first=f.transport.fetch(ENDPOINT,options());await assert.rejects(f.transport.fetch(ENDPOINT,options()),/concurrent_request/);assert.equal(f.reservations.length,1);release();await first;});
test('HTTP failures discard error bodies and permanently block automatic retries',async()=>{let calls=0;const f=fixture({fetch:async()=>{calls++;return new Response(secret,{status:429});}});await assert.rejects(f.transport.fetch(ENDPOINT,options()),error=>error.status===429&&!error.message.includes(secret));await assert.rejects(f.transport.fetch(ENDPOINT,options()),/stopped/);assert.equal(calls,1);});
test('redirect statuses never reach the SDK as useful responses',async()=>{const f=fixture({fetch:async()=>new Response(null,{status:302,headers:{location:'https://example.com'}})});await assert.rejects(f.transport.fetch(ENDPOINT,options()),/provider_http/);});
test('oversized Content-Length is rejected without reading the response',async()=>{const f=fixture({fetch:async()=>new Response('{}',{headers:{'content-length':String(LIMITS.responseBytes+1)}})});await assert.rejects(f.transport.fetch(ENDPOINT,options()),/response_limit/);});
test('streamed response bytes are bounded independently of Content-Length',async()=>{const f=fixture({fetch:async()=>new Response(new Uint8Array(LIMITS.responseBytes+1))});await assert.rejects(f.transport.fetch(ENDPOINT,options()),/response_limit/);});
test('explicit installation intercepts SDK fetch, rejects direct Node HTTP, and restores',async()=>{const originalFetch=globalThis.fetch,http=require('node:http'),originalGet=http.get;const f=fixture();const restore=f.transport.install();try{assert.notEqual(globalThis.fetch,originalFetch);await globalThis.fetch(ENDPOINT,options());assert.throws(()=>http.get('https://example.com'),/unbudgeted_transport/);}finally{restore();}assert.equal(globalThis.fetch,originalFetch);assert.equal(http.get,originalGet);restore();await assert.rejects(f.transport.fetch(ENDPOINT,options()),/stopped/);});

test('the installed application SDK consumes bounded responses without alternate transport or extra requests',async()=>{
 const {GoogleGenerativeAI}=require('../../backend/node_modules/@google/generative-ai');
 const f=fixture({fetch:async()=>new Response(JSON.stringify({candidates:[{content:{role:'model',parts:[{text:'{"bias":"UNCLEAR"}'}]},finishReason:'STOP'}],usageMetadata:{promptTokenCount:4,candidatesTokenCount:8,totalTokenCount:12}}))});
 const restore=f.transport.install();
 try{const model=new GoogleGenerativeAI(secret).getGenerativeModel({model:'gemini-2.5-flash'});const result=await model.generateContent({contents:[{role:'user',parts:[{text:'Public article text'}]}],generationConfig:{temperature:0,responseMimeType:'application/json',maxOutputTokens:2000}});assert.equal(result.response.text(),'{"bias":"UNCLEAR"}');assert.equal(f.reservations.length,1);}
 finally{restore();}
});

test('malformed signal options are refused without reservation or private diagnostic values',async()=>{const f=fixture();await assert.rejects(f.transport.fetch(ENDPOINT,{...options(),signal:{value:secret}}),error=>/request_options/.test(error.message)&&!error.message.includes(secret));assert.equal(f.reservations.length,0);});

test('profile expires at the exact provider alias migration boundary before budget access',()=>{
 assert.equal(plan().expiresBefore,'2026-12-01T00:00:00Z');
 const boundary=Date.parse(EXPIRES_BEFORE);
 assert.doesNotThrow(()=>fixture({now:()=>boundary-1}));
 for(const value of [boundary,boundary+1])assert.throws(()=>fixture({now:()=>value}),/expired_model_profile/);
});
test('invalid clock readings fail closed without budget or network access',()=>{
 for(const value of [NaN,Infinity,-1,'2026-11-14',null,1.5])assert.throws(()=>fixture({now:()=>value}),/invalid_clock/);
 assert.throws(()=>fixture({now:()=>{throw Error(secret);}}),error=>/invalid_clock/.test(error.message)&&!error.message.includes(secret));
 assert.throws(()=>createTransport(SETTINGS,{now:17}),/invalid_clock/);
});
test('a transport created before expiry cannot dispatch after the boundary',async()=>{
 let now=Date.parse(EXPIRES_BEFORE)-1;const f=fixture({now:()=>now});now++;
 await assert.rejects(f.transport.fetch(ENDPOINT,options()),/expired_model_profile/);
 assert.equal(f.reservations.length,0);assert.equal(f.events.length,0);assert.equal(f.transport.inspect().stopped,true);
});
test('expiry is rechecked for subsequent attempts and before explicit installation',async()=>{
 let now=Date.parse(EXPIRES_BEFORE)-1;const f=fixture({now:()=>now});await f.transport.fetch(ENDPOINT,options());now++;
 await assert.rejects(f.transport.fetch(ENDPOINT,options()),/expired_model_profile/);assert.equal(f.reservations.length,1);
 now--;const later=fixture({now:()=>now});now++;const original=globalThis.fetch;assert.throws(()=>later.transport.install(),/expired_model_profile/);assert.equal(globalThis.fetch,original);
});
