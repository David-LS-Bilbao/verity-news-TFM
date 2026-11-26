'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const p=require('../../tools/real-sources/probe.cjs');
const source=p.SOURCES[0],ok=(text,type='application/rss+xml')=>new Response(text,{headers:{'content-type':type}});
test('default plan is inert and declares bounded non-AI scope',()=>{const x=p.plan();assert.equal(x.defaultConnects,false);assert.equal(x.paidCalls,0);assert.equal(x.limits.requests,12);assert.equal(x.limits.articlesPerFeed,2);assert.match(x.scope,/not app ingestion/);});
test('destinations reject private, foreign, credentialed and non-HTTPS targets before fetch',async()=>{for(const value of ['http://www.rtve.es/a','https://localhost/a','https://127.0.0.1/a','https://10.1.1.1/a','https://www.rtve.es.evil.example/a','https://u:p@www.rtve.es/a','https://www.rtve.es:8443/a','https://www.rtve.es/a#frag']){let calls=0;const r=p.createReader({fetchImpl:async()=>{calls++;return ok('');}});await assert.rejects(r.read(value,source));assert.equal(calls,0);}});
test('redirects must remain on the publisher allowlist',async()=>{let calls=0;const r=p.createReader({fetchImpl:async()=>{calls++;return new Response(null,{status:302,headers:{location:'https://127.0.0.1/private'}});}});await assert.rejects(r.read(source.feed,source),/destination-not-approved/);assert.equal(calls,1);});
test('redirects count against the total request cap without retries',async()=>{let calls=0;const r=p.createReader({limits:{...p.LIMITS,requests:2},fetchImpl:async()=>{calls++;return new Response(null,{status:302,headers:{location:'/again'}});}});await assert.rejects(r.read(source.feed,source),/request-limit/);assert.equal(calls,2);});
test('body size enforced for streamed and declared oversized responses',async()=>{for(const header of [false,true]){const r=p.createReader({limits:{...p.LIMITS,maxBytes:3},fetchImpl:async()=>new Response('abcdef',{headers:header?{'content-length':'6'}:{}})});await assert.rejects(r.read(source.feed,source),/body-limit/);}});
test('an unavailable response is recorded without consuming its body or retrying',async()=>{let calls=0;const r=p.createReader({fetchImpl:async()=>{calls++;return new Response('denied',{status:403});}});const value=await r.read(source.feed,source);assert.equal(value.status,403);assert.equal(value.text,'');assert.equal(calls,1);});
test('run parses RSS via supplied parser and saves metadata rather than article text',async()=>{const secret='ARTICLE BODY MUST NOT APPEAR';const result=await p.run({modules:{parser:{parseString:async()=>({items:[{title:'title',link:'https://www.rtve.es/a',isoDate:'2026-11-14T10:00:00Z'}]})},cheerio:null},fetchImpl:async url=>url.endsWith('/a')?new Response('blocked body',{status:403}):ok('<rss></rss>')});assert.equal(result.requests,4);assert.equal(result.bodyTextSaved,false);assert.equal(result.results[0].articles[0].status,'access-blocked');assert.ok(!JSON.stringify(result).includes('blocked body'));assert.equal(result.results[1].articles[0].reason,'destination-not-approved');});
test('HTML disguised as RSS is rejected without parsing articles',async()=>{let parses=0;const result=await p.run({modules:{parser:{parseString:async()=>{parses++;return{items:[]};}},cheerio:null},fetchImpl:async()=>ok('<html>Not a feed</html>','text/html')});assert.equal(parses,0);assert.equal(result.requests,3);assert.ok(result.results.every(x=>x.feed.reason==='not-rss'));});
test('XML declarations do not permit a DOCTYPE/entity payload',async()=>{let parses=0;const result=await p.run({modules:{parser:{parseString:async()=>{parses++;return{items:[]};}},cheerio:null},fetchImpl:async()=>ok('<rss><!DOCTYPE rss [<!ENTITY ext SYSTEM="file:///private">]></rss>')});assert.equal(parses,0);assert.ok(result.results.every(x=>x.feed.reason==='unsafe-xml'));});
test('real installed HTML parser excludes navigation and blocks a declared paywall',()=>{const {createRequire}=require('node:module'),path=require('node:path'),req=createRequire(path.resolve(__dirname,'../../backend/package.json')),cheerio=req('cheerio');const html='<html><nav>NOT ARTICLE</nav><article><p>'+('Original article paragraph. '.repeat(60))+'</p></article></html>';const value=p.analyzeHtml(html,source,cheerio);assert.equal(value.status,'readable-candidate');assert.equal(value.bodyCompletenessVerified,false);assert.equal(value.contentSha256.length,64);assert.ok(!JSON.stringify(value).includes('Original article'));const restricted=p.analyzeHtml(html+'<script type="application/ld+json">{"@type":"NewsArticle","isAccessibleForFree":false}</script>',source,cheerio);assert.equal(restricted.status,'declared-restricted');assert.equal(restricted.contentSha256,null);assert.equal(restricted.extractedChars,0);});

test('article callback receives readable text in memory while report omits it, and paywalls do not reach the callback',async()=>{
 const {createRequire}=require('node:module'),path=require('node:path'),req=createRequire(path.resolve(__dirname,'../../backend/package.json')),cheerio=req('cheerio');
 for(const restricted of [false,true]){
  const text='UNIQUE_PRIVATE_BODY '.repeat(100),captured=[];
  const result=await p.run({modules:{parser:{parseString:async()=>({items:[{title:'Public metadata',link:'https://www.rtve.es/article'}]})},cheerio},fetchImpl:async url=>url.endsWith('/article')?ok('<article><p>'+text+'</p></article>'+(restricted?'<script type="application/ld+json">{"isAccessibleForFree":false}</script>':''),'text/html'):ok('<rss></rss>'),onArticle:async item=>captured.push(item)});
  assert.equal(captured.length,restricted?0:1);if(!restricted)assert.ok(captured[0].text.includes('UNIQUE_PRIVATE_BODY'));assert.ok(!JSON.stringify(result).includes('UNIQUE_PRIVATE_BODY'));
 }
});
test('consumer failure aborts the probe rather than retrying or continuing calls',async()=>{
 const {createRequire}=require('node:module'),path=require('node:path'),req=createRequire(path.resolve(__dirname,'../../backend/package.json')),cheerio=req('cheerio');let calls=0;
 await assert.rejects(p.run({modules:{parser:{parseString:async()=>({items:[{title:'Public',link:'https://www.rtve.es/article'}]})},cheerio},fetchImpl:async url=>{calls++;return url.endsWith('/article')?ok('<article><p>'+('text '.repeat(300))+'</p></article>','text/html'):ok('<rss></rss>');},onArticle:async()=>{throw Error('private consumer error');}}),/article-consumer-failed/);assert.equal(calls,2);
});

test('source selection is closed, unique, at most three, and one-source probes cannot exceed three GETs',async()=>{
 for(const options of [{sources:['https://evil.invalid']},{sources:['rtve','rtve']},{sources:[]},{sources:['rtve','bbc','guardian','eldiario']},{sources:['eldiario'],requestLimit:4}])await assert.rejects(p.run(options));
 assert.ok(Object.isFrozen(p.SOURCES[0].hosts));assert.throws(()=>p.approvedUrl('https://127.0.0.1',{hosts:['127.0.0.1']}),/source-not-approved/);
 const result=await p.run({sources:['eldiario'],modules:{parser:{parseString:async()=>({items:[]})},cheerio:null},fetchImpl:async()=>ok('<rss></rss>')});assert.equal(result.results.length,1);assert.equal(result.results[0].id,'eldiario');assert.equal(result.requestLimit,3);assert.equal(result.requests,1);
});

const fixed=[{sourceId:'eldiario',url:'https://www.eldiario.es/article',title:'Spanish title',sourceContentSha256:'0'.repeat(64)},{sourceId:'guardian',url:'https://www.theguardian.com/article',title:'English title'}];
function realCheerio(){const {createRequire}=require('node:module'),path=require('node:path');return createRequire(path.resolve(__dirname,'../../backend/package.json'))('cheerio');}
test('fixed article selection rejects foreign URLs, duplicates, unknown publishers and more than two before network',async()=>{
 let calls=0;const fetchImpl=async()=>{calls++;return ok('');};
 for(const articles of [[],[fixed[0],fixed[0]],[...fixed,fixed[0]],[{...fixed[0],sourceId:'unknown'}],[{...fixed[0],url:'https://127.0.0.1/a'}],[{...fixed[0],url:'https://www.eldiario.es.evil.invalid/a'}],[{...fixed[0],sourceContentSha256:'bad-hash'}]])await assert.rejects(p.runArticles({articles,fetchImpl}));
 assert.equal(calls,0);
});
test('fixed articles recheck restriction now and never forward its stored body, comparing hashes only when readable',async()=>{
 const text='PRIVATE_CURRENT_ARTICLE '.repeat(70),callbacks=[];
 const result=await p.runArticles({articles:fixed,modules:{cheerio:realCheerio()},fetchImpl:async url=>ok('<article><p>'+text+'</p></article>'+(url.includes('eldiario')?'<script type="application/ld+json">{"isAccessibleForFree":false}</script>':''),'text/html'),onArticle:async value=>callbacks.push(value)});
 assert.equal(result.requests,2);assert.equal(result.results[0].status,'declared-restricted');assert.equal(result.results[0].contentSha256,null);assert.equal(result.results[0].contentChanged,null);assert.equal(callbacks.length,1);assert.equal(callbacks[0].metadata.sourceId,'guardian');assert.ok(callbacks[0].text.includes('PRIVATE_CURRENT_ARTICLE'));assert.ok(!JSON.stringify(result).includes('PRIVATE_CURRENT_ARTICLE'));
});
test('fixed article comparison preserves prior hash and reports both unchanged and changed current text',async()=>{
 const html='<article><p>'+('Public article. '.repeat(90))+'</p></article>',cheerio=realCheerio();const current=p.analyzeHtml(html,p.SOURCES.find(s=>s.id==='eldiario'),cheerio).contentSha256;
 const result=await p.runArticles({articles:[{...fixed[0],sourceContentSha256:current},{...fixed[1],sourceContentSha256:'0'.repeat(64)}],modules:{cheerio},fetchImpl:async()=>ok(html,'text/html')});
 assert.equal(result.results[0].priorContentSha256,current);assert.equal(result.results[0].contentChanged,false);assert.equal(result.results[1].contentChanged,true);assert.equal(result.results[1].contentSha256,current);
});
test('fixed article redirects count toward four GET maximum without retrying the exhausted second request',async()=>{
 let calls=0;const result=await p.runArticles({articles:[{...fixed[0],url:'https://www.eldiario.es/a'},{...fixed[1],url:'https://www.theguardian.com/x'}],modules:{cheerio:realCheerio()},fetchImpl:async raw=>{calls++;const url=new URL(raw);if(url.pathname==='/a'||url.pathname==='/b')return new Response(null,{status:302,headers:{location:url.pathname==='/a'?'/b':'/c'}});if(url.pathname==='/x')return new Response(null,{status:302,headers:{location:'/y'}});return ok('<article><p>'+('Public. '.repeat(160))+'</p></article>','text/html');}});
 assert.equal(calls,4);assert.equal(result.requests,4);assert.equal(result.results[0].status,'readable-candidate');assert.equal(result.results[1].reason,'request-limit');
});
