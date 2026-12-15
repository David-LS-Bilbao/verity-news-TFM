// Persistent local UAT backend; inert unless explicitly started by the guarded launcher.
'use strict';
const path=require('node:path'),http=require('node:http');
const {createRequire}=require('node:module');
const {requireIntegrationDatabase}=require('../../tests/harness/database-guard.cjs');
const {destination,allowedAuth,startupDiagnostic}=require('../../tests/harness/ecosystem-server.cjs');
const AUTHORIZATION='verity-v2-tests-2026-11-13-eur4';
const MODEL_PATHS=new Set(['/v1beta/models/gemini-embedding-001:embedContent','/v1beta/models/gemini-2.5-flash-lite:generateContent']);
function plan(){return{version:'verity-local-uat-server/v1',defaultConnects:false,host:'127.0.0.1',ports:{verity:3160,mba:3162},legacyAI:false,ragModels:['gemini-embedding-001','gemini-2.5-flash-lite'],budget:AUTHORIZATION,production:false};}
function configuration(kind,env=process.env){
 if(!['verity','mba'].includes(kind))throw Error('Unknown UAT server');
 const url=env.VERITY_LOCAL_PERSISTENT==='true'?require('../local/settings.cjs').requireLocalDatabase(kind,env):requireIntegrationDatabase({module:kind,env});
 for(const key of ['VERITY_AI_ENABLED','VERITY_BACKGROUND_JOBS_ENABLED','VERITY_VECTOR_BOOTSTRAP_ENABLED','VERITY_PRICING_BOOTSTRAP_ENABLED','MBA_PRICING_BOOTSTRAP_ENABLED'])if(env[key]!=='false')throw Error('Explicit disabled legacy capabilities required');
 if(env.FIREBASE_PROJECT_ID!=='verity-news-staging-768c7'||env.BIAS_AI_PROVIDER!=='disabled')throw Error('Explicit staging and disabled MBA AI required');
 if(env.DATABASE_URL!==undefined&&env.DATABASE_URL!==url)throw Error('Conflicting disposable database');
 if(env.GOOGLE_API_KEY||env.JINA_API_KEY||(kind==='mba'&&env.GEMINI_API_KEY))throw Error('Legacy provider credentials must be absent');
 const offlineAi=env.VERITY_UAT_OFFLINE_AI==='true';
 if(kind==='verity'){
  if(offlineAi){
   if(env.VERITY_SEMANTIC_MODE!=='off'||env.VERITY_LOCAL_AI_TEST_BUDGET||env.GEMINI_API_KEY)throw Error('Offline UAT requires disabled semantic mode and no paid credentials');
  }else if(env.VERITY_SEMANTIC_MODE!=='parallel'||env.VERITY_LOCAL_AI_TEST_BUDGET!==AUTHORIZATION||typeof env.GEMINI_API_KEY!=='string'||!env.GEMINI_API_KEY||env.GEMINI_API_KEY!==env.GEMINI_API_KEY.trim()||/[\r\n]/.test(env.GEMINI_API_KEY)){
   throw Error('Explicit guarded local RAG required');
  }
 }
 if(env.VERITY_UAT_LIVE_RSS==='true'&&(kind!=='verity'||!offlineAi||!/^[a-f0-9-]{36}$/.test(env.VERITY_UAT_SESSION||'')))throw Error('Live RSS requires an explicit offline UAT session');
 return{kind,url,port:kind==='verity'?3160:3162,rag:kind==='verity'&&!offlineAi};
}
function category(input,options,{rag=false}={}){
 try{
  const url=destination(input,options),method=String(options?.method||input?.method||'GET').toUpperCase();
  if(url.username||url.password||url.hash)return 'blocked';
  if(allowedAuth(url))return 'auth';
  if(rag&&url.protocol==='https:'&&url.hostname==='generativelanguage.googleapis.com'&&(!url.port||url.port==='443')&&!url.search&&method==='POST'&&MODEL_PATHS.has(url.pathname))return url.pathname.endsWith(':embedContent')?'ragEmbedding':'ragGeneration';
 }catch{}
 return 'blocked';
}
function allowedOutbound(input,options,policy){return category(input,options,policy)!=='blocked';}
function networkGuard({rag=false}={}){
 const state={authRequests:0,ragEmbeddingRequests:0,ragGenerationRequests:0,blockedRequests:0},restores=[];
 const check=(input,options)=>{const kind=category(input,options,{rag});if(kind==='blocked'){state.blockedRequests++;throw Error('UAT outbound request blocked');}state[kind+'Requests']++;};
 const originalFetch=globalThis.fetch;
 globalThis.fetch=(input,options)=>{check(input instanceof Request?input.url:input,{...options,method:options?.method||(input instanceof Request?input.method:undefined)});return originalFetch(input,{...options,redirect:'error'});};
 restores.push(()=>{globalThis.fetch=originalFetch;});
 for(const name of ['node:http','node:https']){const transport=require(name);for(const method of ['request','get']){const original=transport[method];transport[method]=function(input,options,...rest){
  if((typeof input==='string'||input instanceof URL)&&options&&typeof options==='object'&&['protocol','host','hostname','port','path','socketPath','createConnection','lookup'].some(key=>options[key]!==undefined)){state.blockedRequests++;throw Error('UAT destination override blocked');}
  if(input&&typeof input==='object'&&!(input instanceof URL)&&['socketPath','createConnection','lookup'].some(key=>input[key]!==undefined)){state.blockedRequests++;throw Error('UAT transport override blocked');}
  const target=typeof input==='object'&&!(input instanceof URL)?{...input,protocol:name==='node:http'?'http:':'https:'}:input;
  check(target,options);return original.call(this,input,options,...rest);
 };restores.push(()=>{transport[method]=original;});}}
 return{state,restore(){for(const restore of restores.reverse())restore();}};
}
function loadApplication(kind,env){
 const root=path.resolve(__dirname,'../..'),base=path.join(root,kind==='verity'?'backend':'media-bias-atlas/backend'),req=createRequire(path.join(base,'package.json'));
 req('ts-node').register({project:path.join(base,'tsconfig.json')});
 const {createServer}=req(path.join(base,'src/infrastructure/http/server.ts'));
 let app,rss;
 if(kind==='verity'){
  const {DependencyContainer}=req(path.join(base,'src/infrastructure/config/dependencies.ts')),container=DependencyContainer.getInstance();
  const {createSemanticRuntime}=req(path.join(base,'src/infrastructure/rag/semantic-runtime.factory.ts'));
  const {SearchNewsUseCase}=req(path.join(base,'src/application/use-cases/search-news.usecase.ts')),{ChatArticleUseCase}=req(path.join(base,'src/application/use-cases/chat-article.usecase.ts')),{ChatGeneralUseCase}=req(path.join(base,'src/application/use-cases/chat-general.usecase.ts'));
  const {SearchController}=req(path.join(base,'src/infrastructure/http/controllers/search.controller.ts')),{ChatController}=req(path.join(base,'src/infrastructure/http/controllers/chat.controller.ts')),{QuotaService}=req(path.join(base,'src/domain/services/quota.service.ts'));
  const semantic=createSemanticRuntime(container.prisma,true,env);
  const {EnsureNewsFreshnessUseCase}=req(path.join(base,'src/application/use-cases/ensure-news-freshness.usecase.ts'));
  const {NewsRefreshController}=req(path.join(base,'src/infrastructure/http/controllers/news-refresh.controller.ts'));
  const ingestOverride={};
  if(env.VERITY_UAT_LIVE_RSS==='true'){rss=require('./rss.cjs').createService(env);const {IngestController}=req(path.join(base,'src/infrastructure/http/controllers/ingest.controller.ts'));ingestOverride.ingestController=new IngestController(rss);ingestOverride.syncFeed=rss.syncFeed;}
  ingestOverride.newsRefreshController=new NewsRefreshController(new EnsureNewsFreshnessUseCase(rss?category=>rss.execute({category}):null));
  app=createServer({...ingestOverride,searchController:new SearchController(new SearchNewsUseCase(container.newsRepository,container.geminiClient,container.vectorClient,semantic),container.newsRepository),chatController:new ChatController(new ChatArticleUseCase(container.newsRepository,container.geminiClient,container.vectorClient,semantic),new ChatGeneralUseCase(container.geminiClient),new QuotaService(req(path.join(base,'src/infrastructure/admin/operational-plans.ts')).operationalPlans))});
 }else app=createServer();
 return{app,startBackground(){rss?.start();},stopBackground(){return rss?.close();},async disconnect(){await rss?.close();if(kind==='verity')await req(path.join(base,'src/infrastructure/admin/admin-access.factory.ts')).closeAdminAccessStores();const singleton=req(path.join(base,kind==='verity'?'src/infrastructure/persistence/prisma.client.ts':'src/infrastructure/database/prismaClient.ts'));if(singleton.closePrismaClient)await singleton.closePrismaClient();else{const prisma=singleton.prisma||singleton.default;if(prisma?.$disconnect)await prisma.$disconnect();}}};
}
async function start(kind,env=process.env,dependencies={}){
 let phase='guard',network,runtime,server;
 try{
  const config=configuration(kind,env);env.DATABASE_URL=config.url;env.DIRECT_URL=config.url;env.NODE_ENV='production';
  phase='network-policy';network=networkGuard({rag:config.rag});
  phase='dependency-container';runtime=(dependencies.loadApplication||loadApplication)(kind,env);
  server=(dependencies.createHttpServer||http.createServer)((request,response)=>{if(env.VERITY_LOCAL_PERSISTENT==='true'&&request.url!=='/health'&&request.url!=='/__harness/network'&&require('../local/runtime.cjs').maintenanceActive(env)){response.statusCode=503;response.setHeader('Retry-After','5');response.setHeader('Content-Type','application/json');response.end(JSON.stringify({success:false,error:'Local database maintenance in progress'}));return;}if(request.url==='/__harness/network'){response.setHeader('Content-Type','application/json');response.setHeader('Cache-Control','no-store');response.end(JSON.stringify(network.state));return;}runtime.app(request,response);});
  phase='listen';await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(config.port,'127.0.0.1',resolve);});runtime.startBackground?.();
  let closing;const stop=()=>void close().then(()=>process.exit(0),()=>process.exit(1));const input=chunk=>{if(chunk.trim()==='stop')stop();};
  const close=()=>closing||(closing=Promise.resolve().then(()=>runtime.stopBackground?.()).then(()=>new Promise(resolve=>server.close(resolve))).then(async()=>{try{await runtime.disconnect();}finally{network.restore();if(dependencies.manageSignals!==false){process.removeListener('SIGTERM',stop);process.removeListener('SIGINT',stop);process.stdin.removeListener('data',input);process.stdin.pause();}}}));
  if(dependencies.manageSignals!==false){process.once('SIGTERM',stop);process.once('SIGINT',stop);process.stdin.setEncoding('utf8');process.stdin.on('data',input);process.stdin.resume();}
  return{close,network:network.state};
 }catch(error){try{await runtime?.disconnect();}finally{network?.restore();}if(error&&typeof error==='object')error.startupPhase=phase;throw error;}
}
module.exports={plan,configuration,allowedOutbound,networkGuard,startupDiagnostic,start};
if(require.main===module){if(process.argv.length===2||process.argv[2]==='plan')console.log(JSON.stringify(plan()));else start(process.argv[2]).catch(error=>{console.error('ECOSYSTEM_DIAGNOSTIC '+JSON.stringify(startupDiagnostic(error,process.argv[2])));process.exitCode=1;});}
