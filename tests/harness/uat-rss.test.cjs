// No real database, Firebase, providers or public RSS in this suite.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const rss=require('../../tools/uat/rss.cjs');
const id='00000000-0000-4000-8000-000000000001';
const state={project:'verity-v2-uat',session:id,ready:true,pid:1234};
const env={PATH:process.env.PATH,VERITY_UAT_SESSION:id,VERITY_UAT_LIVE_RSS:'true',VERITY_UAT_OFFLINE_AI:'true',VERITY_AI_ENABLED:'false',VERITY_BACKGROUND_JOBS_ENABLED:'false'};
const output=data=>'UAT_RSS_RESULT '+JSON.stringify({version:'verity-uat-live-rss/v1',operation:'all',paidAiCalls:0,data});
function memory(options={}){return{read:file=>file.endsWith('owned')?(options.marker||id):JSON.stringify({...state,...options.state}),alive:options.alive||(()=>{})};}
test('worker accepts only its exact active owned session and ready state',()=>{
 assert.equal(rss.session(id,memory()).project,'verity-v2-uat');
 for(const options of [{state:{session:id.replace(/1$/,'2')}},{state:{project:'v1'}},{marker:'different'},{state:{pid:0}},{alive:()=>{throw Error('dead');}}])assert.throws(()=>rss.session(id,memory(options)));
 assert.throws(()=>rss.session(id,memory({state:{ready:false}})),{code:'UAT_NOT_READY'});
});
test('RSS worker has fixed local DB and no inherited credentials or runtime injection',()=>{
 const injected={...env,FIREBASE_PRIVATE_KEY:'fixture',FIREBASE_CLIENT_EMAIL:'fixture',ADMIN_API_SECRET:'fixture',GEMINI_API_KEY:'fixture',JINA_API_KEY:'fixture',GOOGLE_API_KEY:'fixture',OPENAI_API_KEY:'fixture',BIAS_AI_API_KEY:'fixture',NODE_OPTIONS:'--require injected',HTTP_PROXY:'fixture',HTTPS_PROXY:'fixture',DATABASE_URL:'postgresql://remote.invalid/production'};
 const child=rss.workerEnvironment(injected,id);
 for(const name of ['FIREBASE_PRIVATE_KEY','FIREBASE_CLIENT_EMAIL','ADMIN_API_SECRET','GEMINI_API_KEY','JINA_API_KEY','GOOGLE_API_KEY','OPENAI_API_KEY','BIAS_AI_API_KEY','NODE_OPTIONS','HTTP_PROXY','HTTPS_PROXY'])assert.ok(!child[name],name);
 assert.match(child.DATABASE_URL,/@127\.0\.0\.1:55432\/verity_news_integration_test/);assert.equal(child.VERITY_UAT_SESSION,id);
 for(const override of [{VERITY_UAT_LIVE_RSS:'false'},{VERITY_UAT_OFFLINE_AI:'false'},{VERITY_AI_ENABLED:'true'},{VERITY_BACKGROUND_JOBS_ENABLED:'true'}])assert.throws(()=>rss.workerEnvironment({...env,...override},id));
});
test('simultaneous manual and scheduled all requests share one worker and recover after errors',async()=>{
 let calls=0,release,fail=false;
 const service=rss.createService(env,{session:()=>state,write:()=>{},execute:async(exe,args,options)=>{
  calls++;assert.ok(!options.env.GEMINI_API_KEY);assert.ok(args.includes(id));await new Promise(r=>release=r);if(fail)throw Error('fixture timeout');return output({processed:12});
 }});
 const a=service.ingestAll(),b=service.ingestAll();assert.equal(a,b);assert.equal(calls,1);release();assert.deepEqual(await a,{processed:12});
 fail=true;const c=service.ingestAll();release();await assert.rejects(c);assert.equal(calls,2);
 fail=false;const d=service.ingestAll();release();await d;assert.equal(calls,3);await service.close();
});
test('ownership changes before or after a worker fail without publishing a successful report',async()=>{
 let checks=0,writes=0;
 const service=rss.createService(env,{session:()=>{if(++checks>1)throw Error('replaced session');},write:()=>writes++,execute:async()=>output({processed:12})});
 await assert.rejects(service.ingestAll());assert.equal(writes,0);await service.close();
});
test('closing aborts the active worker and prevents timer rescheduling',async()=>{
 let callback,cancelled=false,aborted=false;
 const service=rss.createService(env,{session:()=>state,write:()=>{},schedule:fn=>{callback=fn;return 7;},cancel:id=>{assert.equal(id,7);cancelled=true;},execute:async(exe,args,{signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>{aborted=true;reject(Error('aborted'));},{once:true}))});
 service.start();const job=service.ingestAll();const caught=assert.rejects(job);await service.close();await caught;assert.ok(aborted&&cancelled);await assert.rejects(service.ingestAll(),/closed/);assert.equal(typeof callback,'function');
});
test('scheduled worker retries readiness without connecting, then waits thirty minutes between rounds',async()=>{
 let callback,delay,calls=0,ready=false;
 const service=rss.createService(env,{session:()=>{if(!ready)throw Object.assign(Error('not ready'),{code:'UAT_NOT_READY'});},write:()=>{},schedule:(fn,ms)=>{callback=fn;delay=ms;return 1;},cancel:()=>{},execute:async()=>{calls++;return output({processed:12});}});
 service.start();assert.equal(delay,5000);await callback();assert.equal(calls,0);assert.equal(delay,5000);
 ready=true;await callback();assert.equal(calls,1);assert.equal(delay,rss.INTERVAL);await service.close();
});


test('a reader category joins an active full catalog round without a second worker',async()=>{
 let calls=0,release;
 const data={processed:12,results:{espana:{success:true,newArticles:4,errors:0}}};
 const service=rss.createService(env,{session:()=>state,write:()=>{},execute:async()=>{calls++;await new Promise(r=>release=r);return output(data);}});
 const full=service.ingestAll(),reader=service.execute({category:'espana'});assert.equal(calls,1);release();await full;assert.deepEqual(await reader,data.results.espana);assert.equal(calls,1);await service.close();
});
