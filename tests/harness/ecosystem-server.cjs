'use strict';
const path=require('node:path'),http=require('node:http');
const {createRequire}=require('node:module');
const {requireIntegrationDatabase}=require('./database-guard.cjs');
const HOSTS=new Set(['oauth2.googleapis.com','identitytoolkit.googleapis.com','securetoken.googleapis.com','www.googleapis.com','accounts.google.com','firebase.googleapis.com']);
function destination(input,options){
 if(typeof input==='string'||input instanceof URL)return new URL(input);
 const value=input||options||{};
 return new URL((value.protocol||'https:')+'//'+(value.hostname||value.host||'localhost')+(value.port?':'+value.port:'')+(value.path||'/'));
}
function allowedAuth(input,options){try{
 const url=destination(input,options);
 const pathname=decodeURIComponent(url.pathname);
 if(url.protocol!=='https:'||(url.port&&url.port!=='443')||!HOSTS.has(url.hostname)||url.username||url.password)return false;
 if(url.hostname==='www.googleapis.com')return pathname.startsWith('/identitytoolkit/')||pathname==='/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'||pathname==='/oauth2/v1/certs'||pathname==='/oauth2/v4/token';
 if(url.hostname==='oauth2.googleapis.com')return url.pathname==='/token';
 if(url.hostname==='accounts.google.com')return url.pathname==='/o/oauth2/token';
 return /^\/v[12](?:beta1)?\//.test(url.pathname);
 }catch{return false;}}
function networkCategory(input,options){
 try{const url=destination(input,options),pathname=decodeURIComponent(url.pathname);
 return{host:HOSTS.has(url.hostname)?url.hostname:'other',path:pathname==='/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'?'firebase-certificates':pathname==='/token'||pathname==='/o/oauth2/token'||pathname==='/oauth2/v4/token'?'oauth-token':pathname.startsWith('/identitytoolkit/')||/^\/v[12](?:beta1)?\//.test(pathname)?'identity-api':'other'};
 }catch{return{host:'unparsed',path:'other'};}
}
function networkGuard(){
 const state={authRequests:0,blockedRequests:0,blockedCategories:[]};
 const assert=(input,options)=>{if(!allowedAuth(input,options)){state.blockedRequests++;const category=networkCategory(input,options);if(state.blockedCategories.length<10&&!state.blockedCategories.some(item=>item.host===category.host&&item.path===category.path))state.blockedCategories.push(category);throw Error('Non-auth outbound request blocked');}state.authRequests++;};
 const originalFetch=globalThis.fetch;
 globalThis.fetch=(input,options)=>{assert(input instanceof Request?input.url:input);return originalFetch(input,{...options,redirect:'error'});};
 for(const name of ['node:http','node:https']){const transport=require(name);for(const method of ['request','get']){const original=transport[method];transport[method]=function(input,options,...rest){assert(typeof input==='object'&&!(input instanceof URL)?{protocol:name==='node:http'?'http:':'https:',...input}:input,options);return original.call(this,input,options,...rest);};}}
 return state;
}
function startupDiagnostic(error,kind){
 const phases=new Set(['guard','network-policy','typescript-register','server-import','dependency-container','listen']);
 const codes=new Set(['MODULE_NOT_FOUND','ERR_MODULE_NOT_FOUND','ERR_REQUIRE_ESM','EADDRINUSE','EACCES','ERR_OSSL_PEM_NO_START_LINE','JINA_KEY_REQUIRED']);
 return {event:'ecosystem-startup-failed',kind:['verity','mba'].includes(kind)?kind:'unknown',
 phase:phases.has(error?.startupPhase)?error.startupPhase:'unknown',
 category:error?.name==='TSError'?'typescript':error?.name==='SyntaxError'?'syntax':error?.message==='JINA_API_KEY is required'?'JINA_KEY_REQUIRED':codes.has(error?.code)?error.code:'application-startup',
 typescriptCodes:Array.isArray(error?.diagnosticCodes)?[...new Set(error.diagnosticCodes.filter(code=>Number.isInteger(code)&&code>0&&code<100000))].slice(0,20):[]};
}
async function start(kind,env=process.env){
 let phase='guard';
 try{
 if(!['verity','mba'].includes(kind))throw Error('Unknown server');
 const url=requireIntegrationDatabase({module:kind,env});
 if(env.FIREBASE_PROJECT_ID!=='verity-news-staging-768c7'||env.VERITY_AI_ENABLED!=='false'||env.BIAS_AI_PROVIDER!=='disabled')throw Error('Explicit staging and disabled AI required');
 env.DATABASE_URL=url;env.DIRECT_URL=url;env.NODE_ENV='production';
 phase='network-policy';
 const network=networkGuard(),directory=kind==='verity'?'backend':'media-bias-atlas/backend';
 const base=path.resolve(__dirname,'../..',directory),req=createRequire(path.join(base,'package.json'));
 phase='typescript-register';
 req('ts-node').register({project:path.join(base,'tsconfig.json')});
 phase='server-import';
 const {createServer}=req(path.join(base,'src/infrastructure/http/server.ts'));
 phase='dependency-container';
 const app=createServer();
 const server=http.createServer((request,response)=>{
  if(request.url==='/__harness/network'){response.setHeader('Content-Type','application/json');response.end(JSON.stringify(network));return;}
  app(request,response);
 });
 const port=kind==='verity'?3160:3162;
 phase='listen';
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
 let closing;
 const close=()=>closing||(closing=new Promise(resolve=>server.close(resolve)).then(async()=>{
  // The actual singleton is disconnected; no alternate Prisma client is substituted.
  const singleton=req(path.join(base,kind==='verity'?'src/infrastructure/persistence/prisma.client.ts':'src/infrastructure/database/prismaClient.ts'));
  if(singleton.closePrismaClient)await singleton.closePrismaClient();else{const prisma=singleton.prisma||singleton.default;if(prisma&&prisma.$disconnect)await prisma.$disconnect();}
 }));
 const stop=()=>void close().then(()=>process.exit(0),()=>process.exit(1));
 process.once('SIGTERM',stop);process.once('SIGINT',stop);
 process.stdin.setEncoding('utf8');process.stdin.on('data',chunk=>{if(chunk.trim()==='stop')stop();});process.stdin.resume();
 return{close,network};
 }catch(error){if(error&&typeof error==='object')error.startupPhase=phase;throw error;}
}
module.exports={HOSTS,destination,allowedAuth,networkCategory,networkGuard,startupDiagnostic,start};
if(require.main===module)start(process.argv[2]).catch(error=>{console.error('ECOSYSTEM_DIAGNOSTIC '+JSON.stringify(startupDiagnostic(error,process.argv[2])));process.exitCode=1;});
