"use strict";
const path=require('node:path');
const {createRequire}=require('node:module');
const {requireIntegrationDatabase}=require('./database-guard.cjs');
const fixture=require('./mba-reader-fixture.cjs');
const PORT=3142;
function isolateEnvironment(env){
 const url=requireIntegrationDatabase({module:'mba',env});
 for(const key of Object.keys(env))if(/(?:API_KEY|TOKEN|SECRET|CREDENTIAL|FIREBASE_|GOOGLE_APPLICATION_CREDENTIALS)/i.test(key))delete env[key];
 env.DATABASE_URL=url;env.NODE_ENV='production';env.BIAS_AI_PROVIDER='disabled';
 return url;
}
function blockOutbound(){
 const state={fetchAttempts:0,httpAttempts:0,httpsAttempts:0};
 const block=kind=>()=>{state[kind]++;throw Error('Outbound network is disabled in the reader integration harness');};
 globalThis.fetch=block('fetchAttempts');
 for(const [name,kind]of [['node:http','httpAttempts'],['node:https','httpsAttempts']]){const module=require(name);module.request=block(kind);module.get=block(kind);}
 return state;
}
async function start(){
 const env=process.env;
 isolateEnvironment(env);
 await fixture.withDatabase(fixture.assertFixture,env);
 const network=blockOutbound();
 const localRequire=createRequire(path.resolve(__dirname,'../../media-bias-atlas/backend/package.json'));
 localRequire('ts-node').register({project:path.resolve(__dirname,'../../media-bias-atlas/backend/tsconfig.json')});
 // Bypass index.ts and its dotenv loader: only explicit fixture environment is used.
 const {createServer}=require('../../media-bias-atlas/backend/src/infrastructure/http/server.ts');
 const {prisma}=require('../../media-bias-atlas/backend/src/infrastructure/database/prismaClient.ts');
 const {tokenAndCostService}=require('../../media-bias-atlas/backend/src/infrastructure/observability/index.ts');
 await prisma.$connect();
 // Existing fixture prices make both bootstrap checks read-only; await our pass before readiness.
 await tokenAndCostService.ensureDefaultPricingCatalog();
 const app=createServer();
 app.get('/__harness/network',(_request,response)=>response.json({outboundFetchAttempts:network.fetchAttempts,outboundHttpAttempts:network.httpAttempts,outboundHttpsAttempts:network.httpsAttempts,providersDisabled:true}));
 const server=await new Promise((resolve,reject)=>{const listener=app.listen(PORT,'127.0.0.1',()=>resolve(listener));listener.once('error',reject);});
 let closing=false;
 async function close(){if(closing)return;closing=true;await new Promise(resolve=>server.close(resolve));await prisma.$disconnect();console.log(JSON.stringify({event:'mba-reader-harness-stopped',...network}));}
 const stop=()=>{void close().then(()=>process.exit(0),()=>process.exit(1));};
 process.once('SIGINT',stop);process.once('SIGTERM',stop);
 console.log(JSON.stringify({event:'mba-reader-harness-ready',host:'127.0.0.1',port:PORT,providersDisabled:true}));
 return {server,close,network};
}
module.exports={PORT,isolateEnvironment,blockOutbound,start};
if(require.main===module)start().then(({close})=>{
 process.stdin.setEncoding('utf8');
 process.stdin.on('data',chunk=>{if(chunk.trim()==='stop')void close().then(()=>process.exit(0),()=>process.exit(1));});
 process.stdin.resume();
}).catch(()=>{console.error('Reader server stopped: requires explicit disposable MBA database and prepared fixture. No development environment or provider is used.');process.exitCode=1;});
