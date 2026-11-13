// One cumulative approval for the current local test campaign; independent of run/worktree.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const AUTHORIZATION_ID='verity-v2-tests-2026-11-13-eur4';
const CAP_MICROS_EUR=4000000;
const STATE_FILE=path.join(os.homedir(),'.codex','project-state','verity-news','test-budget-2026-11-13-eur4.json');
const HASH=/^[a-f0-9]{64}$/;
const digest=value=>crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const integer=value=>Number.isSafeInteger(value)&&value>0;
function exact(value,keys){return value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&!Object.getOwnPropertySymbols(value).length&&Object.getOwnPropertyNames(value).length===keys.length&&Object.getOwnPropertyNames(value).every(key=>keys.includes(key)&&Object.hasOwn(Object.getOwnPropertyDescriptor(value,key),'value'));}
function boundFile(file,max=2097152){const stat=fs.lstatSync(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>max)throw Error('Budget state refused');return JSON.parse(fs.readFileSync(file,'utf8'));}
function ensureDirectory(directory){fs.mkdirSync(directory,{recursive:true});let current=directory;for(;;){if(fs.lstatSync(current).isSymbolicLink())throw Error('Budget directory symlink refused');const parent=path.dirname(current);if(parent===current)break;current=parent;}}
function durableNew(file,value){const fd=fs.openSync(file,'wx',0o600);try{fs.writeFileSync(fd,JSON.stringify(value,null,2)+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}
// Windows scanners can temporarily deny replacing a closed file. Only local file commit is retried.
// The project lock remains held, both byte sequences stay unchanged, and no provider callback is repeated.
function atomicReplace(next,file,{platform=process.platform,rename=(a,b)=>fs.renameSync(a,b),wait=ms=>Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms)}={}){
 if(path.resolve(next)!==path.resolve(file)+'.next')throw Error('Invalid atomic replacement paths');
 const bytes=target=>{const stat=fs.lstatSync(target);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>2097152)throw Error('Atomic budget file refused');return fs.readFileSync(target);};
 const expectedNext=crypto.createHash('sha256').update(bytes(next)).digest('hex'),expectedCurrent=crypto.createHash('sha256').update(bytes(file)).digest('hex');
 for(let attempt=0;;attempt++){
  if(crypto.createHash('sha256').update(bytes(next)).digest('hex')!==expectedNext||crypto.createHash('sha256').update(bytes(file)).digest('hex')!==expectedCurrent)throw Error('Atomic budget replacement changed');
  try{rename(next,file);return;}catch(error){if(platform!=='win32'||!['EPERM','EACCES','EBUSY'].includes(error.code)||attempt>=5)throw error;wait(25);}
 }
}
function syncParent(file){if(process.platform==='win32')return;const fd=fs.openSync(path.dirname(file),'r');try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}
function checksum(body){return{...body,checksum:digest(body)};}
function validate(state,latch){
 if(!exact(latch,['authorizationId','capMicrosEUR','nonce'])||latch.authorizationId!==AUTHORIZATION_ID||latch.capMicrosEUR!==CAP_MICROS_EUR||!HASH.test(latch.nonce))throw Error('Budget authorization refused');
 if(!exact(state,['version','authorizationId','capMicrosEUR','nonce','reservations','checksum']))throw Error('Budget state refused');
 const{checksum:claimed,...body}=state;
 if(state.version!=='verity-test-budget/v1'||state.authorizationId!==AUTHORIZATION_ID||state.capMicrosEUR!==CAP_MICROS_EUR||state.nonce!==latch.nonce||claimed!==digest(body)||!Array.isArray(state.reservations)||state.reservations.length>10000)throw Error('Budget state refused');
 const ids=new Set();let reserved=0;
 for(const item of state.reservations){
  if(!exact(item,['attemptId','planHash','requestHash','reservationMicrosEUR','status'])||typeof item.attemptId!=='string'||!/^[-a-zA-Z0-9_:]{1,180}$/.test(item.attemptId)||ids.has(item.attemptId)||!HASH.test(item.planHash)||!HASH.test(item.requestHash)||!integer(item.reservationMicrosEUR)||!['reserved','dispatched','response_received','request_failed'].includes(item.status))throw Error('Budget reservation refused');
  ids.add(item.attemptId);reserved+=item.reservationMicrosEUR;if(!Number.isSafeInteger(reserved)||reserved>CAP_MICROS_EUR)throw Error('Budget total exceeded');
 }
 return reserved;
}
/** The optional filename exists for isolated tests only. CLI and live runners use the canonical file. */
function openBudget({stateFile=STATE_FILE}={}){
 if(typeof stateFile!=='string'||!path.isAbsolute(stateFile))throw Error('Absolute budget state file required');
 const file=path.resolve(stateFile),latchFile=file+'.initialized',lock=file+'.lock';
 function withLock(action){ensureDirectory(path.dirname(file));fs.mkdirSync(lock);try{return action();}finally{fs.rmdirSync(lock);}}
 function read(){const latch=boundFile(latchFile,4096),state=boundFile(file);const reserved=validate(state,latch);return{state,reserved};}
 function replace(state){const{checksum:ignored,...body}=state;const next=file+'.next';durableNew(next,checksum(body));atomicReplace(next,file);const fd=fs.openSync(file,'r+');try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}syncParent(file);}
 function initialize(){return withLock(()=>{if(fs.existsSync(file)||fs.existsSync(latchFile))throw Error('Budget already initialized; reset forbidden');const nonce=crypto.randomBytes(32).toString('hex');const latch={authorizationId:AUTHORIZATION_ID,capMicrosEUR:CAP_MICROS_EUR,nonce};durableNew(latchFile,latch);durableNew(file,checksum({version:'verity-test-budget/v1',...latch,reservations:[]}));syncParent(file);return inspect();});}
 function inspect(){const{state,reserved}=read();return{authorizationId:AUTHORIZATION_ID,capMicrosEUR:CAP_MICROS_EUR,reservedMicrosEUR:reserved,remainingMicrosEUR:CAP_MICROS_EUR-reserved,attempts:state.reservations.length,statusCounts:state.reservations.reduce((counts,item)=>({...counts,[item.status]:(counts[item.status]||0)+1}),{})};}
 function reserve(input){return withLock(()=>{
  if(!exact(input,['attemptId','planHash','requestHash','reservationMicrosEUR'])||!integer(input.reservationMicrosEUR))throw Error('Explicit reservation required');
  const{state,reserved}=read();if(state.reservations.some(item=>item.attemptId===input.attemptId))throw Error('Budget attempt already consumed');
  if(reserved+input.reservationMicrosEUR>CAP_MICROS_EUR)throw Error('Budget total exceeded');
  state.reservations.push({...input,status:'reserved'});const latch=boundFile(latchFile,4096);validate(checksum((({checksum:ignored,...body})=>body)(state)),latch);replace(state);return{attemptId:input.attemptId,reservationMicrosEUR:input.reservationMicrosEUR};
 });}
 function transition(attemptId,from,to){return withLock(()=>{const{state}=read();const item=state.reservations.find(entry=>entry.attemptId===attemptId);if(!item||item.status!==from)throw Error('Budget dispatch replay or uncertain state');item.status=to;replace(state);});}
 async function dispatch(input,request){if(typeof request!=='function')throw Error('Request callback required');reserve(input);transition(input.attemptId,'reserved','dispatched');let result;try{result=await request();}catch(error){try{transition(input.attemptId,'dispatched','request_failed');}catch{}throw error;}transition(input.attemptId,'dispatched','response_received');return result;}
 return{initialize,inspect,reserve,dispatch};
}
function microsEurReservation(microsUSD){if(!integer(microsUSD))throw Error('USD reservation required');const value=(BigInt(microsUSD)*5n+3n)/4n;if(value>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Invalid EUR reservation');return Number(value);}
function main(argv,write=console.log){if(!argv.length||(argv.length===1&&argv[0]==='plan')){write(JSON.stringify({authorizationId:AUTHORIZATION_ID,capMicrosEUR:CAP_MICROS_EUR,stateFile:STATE_FILE,reset:false,defaultConnects:false}));return 0;}const budget=openBudget();if(argv.length===3&&argv[0]==='initialize'&&argv[1]==='--approved-total-eur'&&argv[2]==='4.00')write(JSON.stringify(budget.initialize()));else if(argv.length===1&&argv[0]==='status')write(JSON.stringify(budget.inspect()));else throw Error('Use plan, status or initialize --approved-total-eur 4.00');return 0;}
if(require.main===module){try{process.exitCode=main(process.argv.slice(2));}catch{console.error('Cumulative test budget refused; no reset, refund or state recovery is automatic.');process.exitCode=1;}}
module.exports={AUTHORIZATION_ID,CAP_MICROS_EUR,STATE_FILE,openBudget,microsEurReservation,main,atomicReplace};
