"use strict";
const {test}=require('node:test');const assert=require('node:assert/strict');
const {PROFILE,RESERVATION,requestBody,readJson,freshLedger,createBudgetedTransport}=require('../../tools/embedding-eval/evidence-transport.cjs');
const prompts={proposal:'proposal instructions',verification:'verification instructions'};
const payload=stage=>({systemInstruction:prompts[stage],input:{question:'Pregunta',sources:[]}});
const response=(value={decision:'abstain',reason:'insufficient_evidence'},extra={})=>new Response(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(value)}]}}],usageMetadata:{promptTokenCount:100,candidatesTokenCount:40},...extra}),{headers:{'content-type':'application/json'}});
function setup(overrides={}){
 const state={ledger:freshLedger('a'.repeat(64)),saved:[],calls:[]};
 const transport=createBudgetedTransport({caseId:'case-1',caseHash:'b'.repeat(64),ledger:state.ledger,prompts,apiKey:'private-test-key',save:async x=>{state.saved.push(x);},wait:async()=>{},fetchImpl:async(url,init)=>{state.calls.push({url,init});assert.equal(state.saved.at(-1).attempts.at(-1).status,'reserved');return response();},...overrides});
 return {...state,transport};
}
test('fixed configuration reserves full upper bound before dispatch and never places key in URL or ledger',async()=>{
 const x=setup();await x.transport.generate('proposal',payload('proposal'));assert.equal(RESERVATION,1229);assert.equal(x.ledger.attempts[0].reservation,1229);assert.equal(x.calls.length,1);assert.equal(x.calls[0].init.redirect,'error');assert.equal(x.calls[0].init.headers['x-goog-api-key'],'private-test-key');assert(!x.calls[0].url.includes('private'));assert(!JSON.stringify(x.ledger).includes('private-test-key'));assert.equal(x.ledger.attempts[0].status,'completed');
 const config=JSON.parse(x.calls[0].init.body).generationConfig;assert.equal(config.maxOutputTokens,1024);assert.equal(config.thinkingConfig.thinkingBudget,0);assert.equal(config.candidateCount,1);
});
test('proposal followed by verification is allowed once; duplicate proposal has no dispatch',async()=>{const x=setup();await x.transport.generate('proposal',payload('proposal'));await assert.rejects(x.transport.generate('proposal',payload('proposal')));await x.transport.generate('verification',payload('verification'));await assert.rejects(x.transport.generate('verification',payload('verification')));assert.equal(x.calls.length,2);});
test('verification without proposal never dispatches',async()=>{const x=setup();await assert.rejects(x.transport.generate('verification',payload('verification')));assert.equal(x.calls.length,0);});
test('failure to persist reservation prevents dispatch and leaves failed reservation',async()=>{const x=setup({save:async()=>{throw Error('disk');}});await assert.rejects(x.transport.generate('proposal',payload('proposal')));assert.equal(x.calls.length,0);assert.equal(x.ledger.attempts[0].status,'failed');});
test('network failure is charged as reserved, does not retry and blocks later dispatch',async()=>{let calls=0;const x=setup({fetchImpl:async()=>{calls++;throw Error('secret');}});await assert.rejects(x.transport.generate('proposal',payload('proposal')),e=>!e.message.includes('secret'));await assert.rejects(x.transport.generate('proposal',payload('proposal')));assert.equal(calls,1);assert.equal(x.ledger.attempts[0].status,'failed');});
test('oversized or modified instructions fail without reservation',async()=>{const x=setup();await assert.rejects(x.transport.generate('proposal',{...payload('proposal'),systemInstruction:'other'}));await assert.rejects(x.transport.generate('proposal',{...payload('proposal'),input:{text:'x'.repeat(8192)}}));assert.equal(x.calls.length,0);assert.equal(x.ledger.attempts.length,0);});
test('exhausted attempt cap prevents dispatch',async()=>{const x=setup();x.ledger.attempts=Array.from({length:128},(_,i)=>({caseId:String(i),reservation:1229,status:'completed'}));await assert.rejects(x.transport.generate('proposal',payload('proposal')));assert.equal(x.calls.length,0);});
test('budget overflow prevents dispatch even below attempt cap',async()=>{const x=setup();x.ledger.attempts=[{caseId:'other',reservation:199000,status:'completed'}];await assert.rejects(x.transport.generate('proposal',payload('proposal')));assert.equal(x.calls.length,0);});
test('abort during pacing prevents provider dispatch',async()=>{const c=new AbortController();const x=setup({wait:async()=>c.abort()});await assert.rejects(x.transport.generate('proposal',payload('proposal'),c.signal));assert.equal(x.calls.length,0);assert.equal(x.ledger.attempts.length,0);});
test('concurrent calls are refused while reservation is pending',async()=>{let release;const x=setup({wait:()=>new Promise(r=>{release=r;})});const p=x.transport.generate('proposal',payload('proposal'));await assert.rejects(x.transport.generate('proposal',payload('proposal')));release();await p;assert.equal(x.calls.length,1);});
test('blocked and truncated responses never become answers',async()=>{await assert.rejects(readJson(response({}, {promptFeedback:{blockReason:'SAFETY'}})));const r=new Response(JSON.stringify({candidates:[{finishReason:'MAX_TOKENS',content:{parts:[{text:'{}'}]}}]}),{headers:{'content-type':'application/json'}});await assert.rejects(readJson(r));});
test('response byte ceiling applies even when content length is absent',async()=>{await assert.rejects(readJson(new Response('x'.repeat(65537),{headers:{'content-type':'application/json'}})));});
test('unexpected billed thinking or input token overflow stops subsequent requests',async()=>{for(const usageMetadata of [{promptTokenCount:8193,candidatesTokenCount:1},{promptTokenCount:1,candidatesTokenCount:1,thoughtsTokenCount:1}]){const x=setup({fetchImpl:async()=>response({}, {usageMetadata})});await assert.rejects(x.transport.generate('proposal',payload('proposal')));assert.equal(x.ledger.attempts[0].status,'failed');}});
test('request body contains no tools or implicit retrieval',()=>{const b=requestBody('proposal',payload('proposal'),prompts);assert.equal(b.tools,undefined);assert.equal(b.cachedContent,undefined);assert.equal(PROFILE.model,'gemini-2.5-flash-lite');});

test('two transport instances cannot concurrently consume the same ledger',async()=>{let release;const ledger=freshLedger('a'.repeat(64));const a=setup({ledger,wait:()=>new Promise(r=>{release=r;})});const b=setup({ledger});const pending=a.transport.generate('proposal',payload('proposal'));await assert.rejects(b.transport.generate('proposal',payload('proposal')));assert.equal(b.calls.length,0);release();await pending;assert.equal(ledger.attempts.length,1);});

test('HTTP failures persist status and safe category without provider body or key',async()=>{
 for(const status of [400,401,403,404,429,500]){
  let calls=0;const x=setup({fetchImpl:async()=>{calls++;return new Response('sensitive-provider-body private-test-key',{status,headers:{'content-type':'application/json'}});}});
  await assert.rejects(x.transport.generate('proposal',payload('proposal')));
  assert.equal(x.ledger.attempts[0].httpStatus,status);assert.equal(x.ledger.attempts[0].failureCode,'http_error');assert.equal(calls,1);
  assert(!JSON.stringify(x.ledger).includes('sensitive-provider-body'));assert(!JSON.stringify(x.ledger).includes('private-test-key'));
 }
});
test('network failure records a safe category without inferring an HTTP response',async()=>{const x=setup({fetchImpl:async()=>{throw Error('private-network-detail');}});await assert.rejects(x.transport.generate('proposal',payload('proposal')));assert.equal(x.ledger.attempts[0].failureCode,'network_error');assert.equal(x.ledger.attempts[0].httpStatus,undefined);assert(!JSON.stringify(x.ledger).includes('private-network-detail'));});
test('invalid outer JSON and invalid model JSON remain distinguishable locally',async()=>{
 const responses=[new Response('not-json',{headers:{'content-type':'application/json'}}),new Response(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:'not-json'}]}}]}),{headers:{'content-type':'application/json'}})];
 for(const [i,r]of responses.entries()){const x=setup({fetchImpl:async()=>r});await assert.rejects(x.transport.generate('proposal',payload('proposal')));assert.equal(x.ledger.attempts[0].failureCode,i===0?'invalid_response_json':'invalid_model_json');assert.equal(x.ledger.attempts[0].httpStatus,200);}
});
test('failure to save reservation is classified without attempting the network',async()=>{const x=setup({save:async()=>{throw Error('sensitive-path');}});await assert.rejects(x.transport.generate('proposal',payload('proposal')));assert.equal(x.ledger.attempts[0].failureCode,'persistence_failed');assert.equal(x.calls.length,0);});

test('single-call diagnostic limits reserve once and forbid a second stage or another proposal',async()=>{
 const limits={maxAttempts:1,budgetMicrosUSD:2000};const ledger=freshLedger('a'.repeat(64),limits);const x=setup({ledger,limits});
 assert.equal(ledger.maxAttempts,1);assert.equal(ledger.budgetMicrosUSD,2000);
 await x.transport.generate('proposal',payload('proposal'));
 await assert.rejects(x.transport.generate('verification',payload('verification')));
 await assert.rejects(x.transport.generate('proposal',payload('proposal')));
 assert.equal(x.calls.length,1);assert.equal(ledger.attempts.length,1);assert.equal(ledger.attempts[0].reservation,1229);
});
test('invalid or inflated diagnostic limits fail before any dispatch',()=>{
 const invalid=[null,{},[],{maxAttempts:0,budgetMicrosUSD:2000},{maxAttempts:129,budgetMicrosUSD:200000},{maxAttempts:1.5,budgetMicrosUSD:2000},{maxAttempts:1,budgetMicrosUSD:1228},{maxAttempts:2,budgetMicrosUSD:2000},{maxAttempts:1,budgetMicrosUSD:200001},{maxAttempts:1,budgetMicrosUSD:Infinity},{maxAttempts:1,budgetMicrosUSD:2000,extra:true},Object.create({maxAttempts:1,budgetMicrosUSD:2000})];
 for(const limits of invalid){assert.throws(()=>freshLedger('a'.repeat(64),limits));assert.throws(()=>setup({limits}));}
 let accessed=false;const getter={budgetMicrosUSD:2000};Object.defineProperty(getter,'maxAttempts',{get(){accessed=true;return 1;},enumerable:true});
 assert.throws(()=>freshLedger('a'.repeat(64),getter));assert.equal(accessed,false);
});
test('mutating caller-owned limits cannot expand an existing diagnostic transport',async()=>{
 const limits={maxAttempts:1,budgetMicrosUSD:2000};const ledger=freshLedger('a'.repeat(64),limits);const x=setup({ledger,limits});
 limits.maxAttempts=128;limits.budgetMicrosUSD=200000;
 await x.transport.generate('proposal',payload('proposal'));await assert.rejects(x.transport.generate('verification',payload('verification')));
 assert.equal(x.calls.length,1);assert.equal(ledger.maxAttempts,1);assert.equal(ledger.budgetMicrosUSD,2000);
});
test('diagnostic ledger must match the snapshotted limits before dispatch',async()=>{
 const limits={maxAttempts:1,budgetMicrosUSD:2000};const ledger=freshLedger('a'.repeat(64),limits);const x=setup({ledger,limits});ledger.maxAttempts=128;ledger.budgetMicrosUSD=200000;
 await assert.rejects(x.transport.generate('proposal',payload('proposal')));assert.equal(x.calls.length,0);assert.equal(ledger.attempts.length,0);
});
test('tampering with diagnostic ledger limits during pacing cannot bypass checks',async()=>{
 const limits={maxAttempts:1,budgetMicrosUSD:2000};const ledger=freshLedger('a'.repeat(64),limits);const x=setup({ledger,limits,wait:async()=>{ledger.maxAttempts=128;ledger.budgetMicrosUSD=200000;}});
 await assert.rejects(x.transport.generate('proposal',payload('proposal')));assert.equal(x.calls.length,0);assert.equal(ledger.attempts.length,0);
});

test('token rejection persists safe counters and a precise reason without altering hard limits',async()=>{
 const cases=[[{promptTokenCount:8193,candidatesTokenCount:2},'input_token_ceiling_exceeded'],[{promptTokenCount:2,candidatesTokenCount:1025},'output_token_ceiling_exceeded'],[{promptTokenCount:2,candidatesTokenCount:2,thoughtsTokenCount:1},'unexpected_thinking_tokens'],[{promptTokenCount:2},'invalid_candidates_token_count']];
 for(const [usageMetadata,reason]of cases){const x=setup({fetchImpl:async()=>response({}, {usageMetadata})});await assert.rejects(x.transport.generate('proposal',payload('proposal')));const a=x.ledger.attempts[0];assert.equal(a.failureCode,'unexpected_token_usage');assert.equal(a.usageViolation,reason);assert.equal(a.usageObserved.counters.promptTokenCount.value,usageMetadata.promptTokenCount);assert.equal(a.status,'failed');assert.equal(a.reservation,1229);}
});
test('usage inspection stores no strings, objects, unknown keys or accessor values',()=>{
 const {inspectUsage}=require('../../tools/embedding-eval/evidence-transport.cjs');let accessed=false;const u={promptTokenCount:50,candidatesTokenCount:'private-key',secretUnknownField:'personal@example.test'};Object.defineProperty(u,'thoughtsTokenCount',{get(){accessed=true;return 'secret';},enumerable:true});const r=inspectUsage(u);assert.equal(accessed,false);assert.equal(r.violation,'invalid_candidates_token_count');assert.equal(r.snapshot.counters.candidatesTokenCount.state,'invalid');assert.equal(r.snapshot.unknownFieldCount,1);for(const secret of ['private-key','secretUnknownField','personal@example.test'])assert(!JSON.stringify(r).includes(secret));
});
test('missing, null, malformed and negative token metadata remain fail-closed',()=>{
 const {inspectUsage}=require('../../tools/embedding-eval/evidence-transport.cjs');for(const usage of [undefined,null,[],{},'secret',{promptTokenCount:-1,candidatesTokenCount:1},{promptTokenCount:0.5,candidatesTokenCount:1},{promptTokenCount:Number.MAX_SAFE_INTEGER+1,candidatesTokenCount:1},{promptTokenCount:null,candidatesTokenCount:1},{promptTokenCount:1,candidatesTokenCount:NaN},{promptTokenCount:1,candidatesTokenCount:1,thoughtsTokenCount:'0'}])assert.notEqual(inspectUsage(usage).violation,null);
});
test('documented zero or absent thinking counter is accepted without inventing other counters',()=>{
 const {inspectUsage}=require('../../tools/embedding-eval/evidence-transport.cjs');for(const usage of [{promptTokenCount:2,candidatesTokenCount:3},{promptTokenCount:2,candidatesTokenCount:3,thoughtsTokenCount:0}]){const r=inspectUsage(usage);assert.equal(r.violation,null);assert.equal(r.snapshot.counters.totalTokenCount.state,'missing');}
});
