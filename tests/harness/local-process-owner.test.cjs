// Process results are injected; no process inspection, services or database access.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {isManager}=require('../../tools/local/process-owner.cjs');
const script=path.win32.resolve(__dirname,'../../tools/local/local.cjs');
const quoted=value=>String.fromCharCode(34)+value+String.fromCharCode(34);
const node=quoted(path.win32.join('C:'+path.win32.sep,'Program Files','nodejs','node.exe'));
const inspect=info=>({execute:async()=>JSON.stringify(info)});

test('matches this checkout manager with quoted Windows paths, spaces and an env-file option',async()=>{
 assert.equal(await isManager(1234,inspect({name:'node.exe',commandLine:node+' --env-file=backend/.env.local '+quoted(script)+' start'})),true);
 assert.equal(await isManager(1234,inspect({name:'NODE.EXE',commandLine:node+' '+quoted(script.replaceAll(path.win32.sep,'/'))+' start'})),true);
});
test('accepts canonical relative script paths and consumes Node options separately from script args',async()=>{
 for(const source of ['tools/local/local.cjs',path.win32.join('tools','local','local.cjs'),'.'+path.win32.sep+path.win32.join('tools','local','local.cjs')]){
  assert.equal(await isManager(1234,inspect({name:'node.exe',commandLine:'node --env-file '+quoted('backend/config with spaces.env')+' '+quoted(source)+' start'})),true);
 }
 assert.equal(await isManager(1234,inspect({name:'node.exe',commandLine:'node --no-warnings -- tools/local/local.cjs start'})),true);
});
test('rejects a reused PID owned by another app, a different Node script or a different checkout',async()=>{
 const commands=[
  {name:'chrome.exe',commandLine:node+' '+quoted(script)+' start'},
  {name:'node.exe',commandLine:'node other.cjs start'},
  {name:'node.exe',commandLine:'node tools/uat/local.cjs start'},
  {name:'node.exe',commandLine:'node '+quoted(path.win32.join('D:'+path.win32.sep,'another checkout','tools','local','local.cjs'))+' start'},
  {name:'node.exe',commandLine:'node tools/local/local.cjs stop'},
  {name:'node.exe',commandLine:'node tools/local/local.cjs status start'},
  {name:'node.exe',commandLine:'node tools/local/local.cjs start --force'},
  {name:'node.exe',commandLine:'node --require tools/local/local.cjs start'},
  {name:'node.exe',commandLine:'node --eval '+quoted('tools/local/local.cjs start')},
  {name:'node.exe',commandLine:'node -econsole.log(1) tools/local/local.cjs start'},
  {name:'node.exe',commandLine:'node --test tools/local/local.cjs start'},
  {name:'node.exe',commandLine:'node '+String.fromCharCode(34)+'tools/local/local.cjs start'},
 ];
 for(const info of commands)assert.equal(await isManager(1234,inspect(info)),false);
});
test('invalid PIDs do not invoke process inspection',async()=>{
 let calls=0;
 for(const pid of [undefined,null,'1234',0,-1,1.2,NaN,Infinity,2**32,Number.MAX_SAFE_INTEGER])assert.equal(await isManager(pid,{execute:async()=>{calls++;return{};}}),false);
 assert.equal(calls,0);
});
test('inspection requests only name and command line of the numeric PID with a sanitized environment',async()=>{
 const previous=process.env.GEMINI_API_KEY;process.env.GEMINI_API_KEY='fixture-not-to-be-forwarded';
 try{
  let calls=0;assert.equal(await isManager(4321,{execute:async(executable,args,options)=>{
   calls++;assert.equal(executable,'powershell.exe');assert.deepEqual(args.slice(0,3),['-NoProfile','-NonInteractive','-EncodedCommand']);
   const code=Buffer.from(args[3],'base64').toString('utf16le');assert.ok(code.includes("-Filter 'ProcessId=4321'"));assert.ok(code.includes('-Property Name,CommandLine'));
   assert.ok(!code.includes('Environment'));assert.equal(options.env.GEMINI_API_KEY,undefined);assert.equal(options.windowsHide,true);assert.equal(options.timeout,10000);
   return{name:'node.exe',commandLine:'node tools/local/local.cjs start'};
  }}),true);assert.equal(calls,1);
 }finally{if(previous===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=previous;}
});
test('missing processes, malformed responses and command failures return false without leaking errors',async()=>{
 for(const info of [null,[],{}, {name:'node.exe',commandLine:null},{name:'node.exe',commandLine:''}])assert.equal(await isManager(1234,inspect(info)),false);
 assert.equal(await isManager(1234,{execute:async()=>'{not-json'}),false);
 assert.equal(await isManager(1234,{execute:async()=>{throw Error('fixture private details');}}),false);
});
