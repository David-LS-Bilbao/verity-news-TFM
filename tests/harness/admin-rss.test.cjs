'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const {Readable} = require('node:stream');
const https = require('node:https');
const dns = require('node:dns/promises');
const {validateRssUrl, fetchRssXml} = require('../../tools/admin/rss.cjs');
const rss = require('../../tools/uat/rss.cjs');
const url = 'https://news.example/feed';
const address = {address:'93.184.216.34', family:4};

test('rejects unsafe URLs before DNS, including normalized private and transition addresses', () => {
  for (const bad of ['file:///x','http://[::1]/','http://[::ffff:127.0.0.1]/','https://[2002:7f00:1::1]/',
    'http://localhost./','https://a.internal','http://2130706433/','http://0x7f.1/','http://10.1.1.1/',
    'https://example.org:8080/','https://u:p@public.example/','http://foo/','http://100.64.10.1/',
    'http://169.254.169.254/','http://public.example/#a',url+'?API_KEY=private',url+'?%74oken=private']) {
    assert.throws(() => validateRssUrl(bad), /UNSAFE_FEED_URL/);
  }
  assert.equal(validateRssUrl(url+'?ch=123'), url+'?ch=123');
});

function mockNetwork(t, hops, answers = () => [address]) {
  const lookups = [], requests = [];
  t.mock.method(dns,'lookup', async host => { lookups.push(host); return answers(lookups.length); });
  t.mock.method(https,'request', (target, options, deliver) => {
    requests.push(target.href);
    const req = new EventEmitter();
    assert.equal(options.agent,false);
    options.lookup(target.hostname,{all:true},(error,list) => {assert.equal(error,null);assert.deepEqual(list,[address]);});
    options.lookup(target.hostname,{},(error,ip,family) => {assert.equal(error,null);assert.equal(ip,address.address);assert.equal(family,4);});
    req.end = () => {
      const hop = hops.shift();
      const response = Readable.from([Buffer.from(hop.body ?? '<rss/>')]);
      Object.assign(response,{statusCode:hop.status ?? 200,headers:hop.headers ?? {},complete:hop.complete ?? true});
      deliver(response);
    };
    return req;
  });
  return {lookups, requests};
}

test('revalidates each redirect, checks every DNS answer and pins validated addresses', async t => {
  const {lookups,requests} = mockNetwork(t,[{status:301,headers:{location:'/two'}},{}]);
  assert.equal(await fetchRssXml(url),'<rss/>');
  assert.deepEqual(lookups,['news.example','news.example']);
  assert.deepEqual(requests,[url,'https://news.example/two']);
});
test('mixed public and internal answers on next hop do not reach the second socket', async t => {
  const {requests} = mockNetwork(t,[{status:302,headers:{location:'https://other.example/'}}],
    n => n===1 ? [address] : [address,{address:'192.168.1.2',family:4}]);
  await assert.rejects(fetchRssXml(url),/UNSAFE_FEED_URL/);
  assert.deepEqual(requests,[url]);
});
test('redirects, encodings, oversized or incomplete bodies and XML declarations fail safely', async t => {
  const redirect = location => ({status:302,headers:{location}});
  const cases = [
    [redirect('http://other.example'),/UNSAFE/],[redirect('https://[::1]/'),/UNSAFE/],
    [{headers:{'content-encoding':'gzip'}},/RSS_ENCODING/],[{body:'a'.repeat(2097153)},/RSS_SIZE/],
    [{complete:false},/RSS_XML/],[{body:'<!DOCTYPE rss><rss/>'},/RSS_XML/],[{status:500},/RSS_HTTP/],
  ];
  const {requests} = mockNetwork(t,[...cases.map(c=>c[0]), ...Array(4).fill(redirect('/loop'))]);
  for (const [,pattern] of cases) await assert.rejects(fetchRssXml(url),pattern);
  await assert.rejects(fetchRssXml(url),/RSS_REDIRECT/);
  assert.equal(requests.length,cases.length+4);
});
test('only an operation UUID can dispatch a single Verity feed, never a URL, and it cannot clobber the scheduler report',async()=>{
  const id='00000000-0000-4000-8000-000000000001';
  const env={VERITY_UAT_SESSION:id,VERITY_UAT_LIVE_RSS:'true',VERITY_UAT_OFFLINE_AI:'true',VERITY_AI_ENABLED:'false',VERITY_BACKGROUND_JOBS_ENABLED:'false'};
  const data={id,status:'COMPLETED',actorUid:'fixture'};
  let calls=0, release;
  const service=rss.createService(env,{session:()=>{},write:()=>assert.fail('report replaced'),execute:async(_exe,args)=>{
    assert.deepEqual(args.slice(-2),['feed',id]);calls++;
    await new Promise(r=>{release=r;});
    return 'UAT_RSS_RESULT '+JSON.stringify({version:'verity-uat-live-rss/v1',operation:'feed',paidAiCalls:0,data});
  }});
  await assert.rejects(service.syncFeed(url));
  const pending=service.syncFeed(id);
  assert.equal(service.syncFeed(id),pending);
  await assert.rejects(service.syncFeed(id.replace(/1$/,'2')),{code:'RSS_BUSY'});
  release();assert.deepEqual(await pending,data);assert.equal(calls,1);
  await service.close();
});
