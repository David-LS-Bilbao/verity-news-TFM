// Read-only Firebase Management metadata. Public client settings stay in ignored local output.
'use strict';
const fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module');
const {configuration}=require('./validate.cjs');
const ROOT=path.resolve(__dirname,'../..'),OUTPUT=path.join(ROOT,'tmp/firebase-browser/web-config.json');
const FIELDS=['apiKey','authDomain','projectId','storageBucket','messagingSenderId','appId'];
async function retrieve(env=process.env,dependencies={}) {
 const config=configuration(env);
 const credential=dependencies.credential||(()=>{const req=createRequire(path.join(ROOT,'backend/package.json'));return req('firebase-admin/app').cert({projectId:config.projectId,clientEmail:config.clientEmail,privateKey:config.privateKey});});
 const access=await credential().getAccessToken();
 const fetcher=dependencies.fetch||fetch;
 const get=async url=>{
  const response=await fetcher(url,{method:'GET',redirect:'error',headers:{authorization:'Bearer '+access.access_token},signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('Firebase staging metadata unavailable');return response.json();
 };
 const apps=await get('https://firebase.googleapis.com/v1beta1/projects/'+config.projectId+'/webApps');
 if(!Array.isArray(apps.apps)||apps.apps.length!==1||!/^1:\d+:web:[a-z0-9]+$/i.test(apps.apps[0].appId))throw Error('Exactly one staging web application is required');
 const raw=await get('https://firebase.googleapis.com/v1beta1/projects/'+config.projectId+'/webApps/'+encodeURIComponent(apps.apps[0].appId)+'/config');
 if(raw.projectId!==config.projectId||raw.apiKey!==config.webApiKey||FIELDS.some(key=>typeof raw[key]!=='string'||!raw[key].trim()))throw Error('Firebase public client configuration refused');
 const result=Object.fromEntries(FIELDS.map(key=>[key,raw[key]]));
 (dependencies.write||((value)=>{fs.mkdirSync(path.dirname(OUTPUT),{recursive:true});fs.writeFileSync(OUTPUT,JSON.stringify(value));}))(result);
 return{status:'passed',publicConfigurationRetrieved:true,fields:FIELDS,output:'tmp/firebase-browser/web-config.json'};
}
async function main(argv,dependencies={}) {
 const write=dependencies.output||console.log;
 if(!argv.length||(argv.length===1&&argv[0]==='plan')){write(JSON.stringify({mode:'read-only',command:'run',output:'tmp/firebase-browser/web-config.json',defaultConnects:false}));return 0;}
 if(argv.length!==1||argv[0]!=='run')throw Error('Use plan or run');
 write(JSON.stringify(await retrieve(dependencies.env||process.env,dependencies)));return 0;
}
if(require.main===module)main(process.argv.slice(2)).then(code=>{process.exitCode=code;}).catch(()=>{console.error('Firebase web configuration retrieval refused or failed; no values shown.');process.exitCode=1;});
module.exports={FIELDS,retrieve,main};
