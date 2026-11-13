"use strict";
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const guard=require('../../tools/test-budget/guard.cjs');
function fixture(){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'verity-budget-windows-')),file=path.join(root,'state.json'),next=file+'.next';
 const original=Buffer.from('{"original":"preserve exact bytes"}\r\n'),candidate=Buffer.from('{"candidate":"commit exact bytes"}\n');
 fs.writeFileSync(file,original);fs.writeFileSync(next,candidate);
 return{root,file,next,original,candidate,close(){const absolute=path.resolve(root);if(path.dirname(absolute)!==path.resolve(os.tmpdir())||!path.basename(absolute).startsWith('verity-budget-windows-'))throw Error('Unsafe temporary cleanup');fs.rmSync(absolute,{recursive:true,force:true});}};
}
const denied=code=>Object.assign(new Error('Synthetic local file contention'),{code});
for(const code of ['EPERM','EACCES','EBUSY'])test('Windows '+code+' retries only two local commits then preserves exact candidate bytes',()=>{
 const f=fixture(),waits=[];let attempts=0;
 try{guard.atomicReplace(f.next,f.file,{platform:'win32',rename:(next,file)=>{attempts++;assert.equal(next,f.next);assert.equal(file,f.file);assert.deepEqual(fs.readFileSync(next),f.candidate);assert.deepEqual(fs.readFileSync(file),f.original);if(attempts<=2)throw denied(code);fs.renameSync(next,file);},wait:ms=>{waits.push(ms);assert.deepEqual(fs.readFileSync(f.file),f.original);assert.deepEqual(fs.readFileSync(f.next),f.candidate);}});
  assert.equal(attempts,3);assert.deepEqual(waits,[25,25]);assert.deepEqual(fs.readFileSync(f.file),f.candidate);assert.equal(fs.existsSync(f.next),false);
 }finally{f.close();}
});
for(const [platform,code]of [['linux','EPERM'],['darwin','EACCES'],['win32','ENOENT'],['win32','EIO']])test(platform+' '+code+' fails immediately without waits or byte changes',()=>{
 const f=fixture(),failure=denied(code);let attempts=0,waits=0;
 try{assert.throws(()=>guard.atomicReplace(f.next,f.file,{platform,rename:()=>{attempts++;throw failure;},wait:()=>waits++}),error=>error===failure);assert.equal(attempts,1);assert.equal(waits,0);assert.deepEqual(fs.readFileSync(f.file),f.original);assert.deepEqual(fs.readFileSync(f.next),f.candidate);}finally{f.close();}
});
test('permanent Windows contention stops after six local attempts and five bounded waits',()=>{
 const f=fixture(),failure=denied('EPERM'),waits=[];let attempts=0;
 try{assert.throws(()=>guard.atomicReplace(f.next,f.file,{platform:'win32',rename:()=>{attempts++;throw failure;},wait:ms=>waits.push(ms)}),error=>error===failure);assert.equal(attempts,6);assert.deepEqual(waits,[25,25,25,25,25]);assert.deepEqual(fs.readFileSync(f.file),f.original);assert.deepEqual(fs.readFileSync(f.next),f.candidate);}finally{f.close();}
});
for(const target of ['next','file'])test('changing '+target+' during a retry wait refuses another rename',()=>{
 const f=fixture();let attempts=0,waits=0;
 try{assert.throws(()=>guard.atomicReplace(f.next,f.file,{platform:'win32',rename:()=>{attempts++;throw denied('EBUSY');},wait:ms=>{assert.equal(ms,25);waits++;fs.writeFileSync(f[target],'UNEXPECTED FILE CHANGE');}}),/replacement changed/);assert.equal(attempts,1);assert.equal(waits,1);assert.deepEqual(fs.readFileSync(f[target==='next'?'file':'next']),f[target==='next'?'original':'candidate']);}finally{f.close();}
});
for(const target of ['next','file'])test('refuses a symlink or junction substituted for '+target+' before commit',()=>{
 const f=fixture();let attempts=0,waits=0;
 try{fs.unlinkSync(f[target]);const directory=path.join(f.root,'own-link-target');fs.mkdirSync(directory);fs.symlinkSync(directory,f[target],process.platform==='win32'?'junction':'dir');assert.equal(fs.lstatSync(f[target]).isSymbolicLink(),true);assert.throws(()=>guard.atomicReplace(f.next,f.file,{platform:'win32',rename:()=>attempts++,wait:()=>waits++}),/file refused/);assert.equal(attempts,0);assert.equal(waits,0);}finally{f.close();}
});
test('refuses unrelated or reversed replacement paths without opening or renaming them',()=>{
 const f=fixture();let attempts=0;
 try{for(const [next,file]of [[f.next+'.other',f.file],[f.file,f.next],[path.join(f.root,'other.next'),f.file]])assert.throws(()=>guard.atomicReplace(next,file,{platform:'win32',rename:()=>attempts++}),/replacement paths/);assert.equal(attempts,0);assert.deepEqual(fs.readFileSync(f.file),f.original);assert.deepEqual(fs.readFileSync(f.next),f.candidate);}finally{f.close();}
});
for(const target of ['next','file'])test('refuses oversized '+target+' before any replacement',()=>{
 const f=fixture();let attempts=0;
 try{fs.writeFileSync(f[target],Buffer.alloc(2097153,120));assert.throws(()=>guard.atomicReplace(f.next,f.file,{platform:'win32',rename:()=>attempts++}),/file refused/);assert.equal(attempts,0);}finally{f.close();}
});
test('a real Windows temporary ledger survives two reservation rename denials before exactly one provider callback', {skip:process.platform!=='win32'},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'verity-budget-windows-')),file=path.join(root,'ledger.json'),budget=guard.openBudget({stateFile:file});
 const originalRename=fs.renameSync;let denials=0,renames=0,callbacks=0;
 try{
  budget.initialize();fs.renameSync=(next,target)=>{if(target===file){renames++;if(denials<2){denials++;throw denied('EPERM');}}return originalRename(next,target);};
  const input={attemptId:'windows-commit-once',planHash:'a'.repeat(64),requestHash:'b'.repeat(64),reservationMicrosEUR:4000000};
  const answer=await budget.dispatch(input,async()=>{callbacks++;const persisted=JSON.parse(fs.readFileSync(file,'utf8'));assert.equal(persisted.reservations.length,1);assert.equal(persisted.reservations[0].status,'dispatched');assert.equal(budget.inspect().reservedMicrosEUR,4000000);assert.equal(denials,2);return 'one synthetic provider result';});
  assert.equal(answer,'one synthetic provider result');assert.equal(callbacks,1);assert.equal(denials,2);assert.equal(renames,5);assert.equal(budget.inspect().reservedMicrosEUR,4000000);assert.equal(budget.inspect().statusCounts.response_received,1);
  await assert.rejects(budget.dispatch({...input,attemptId:'another-run',reservationMicrosEUR:1},async()=>{callbacks++;}));assert.throws(()=>budget.initialize(),/reset forbidden/);assert.equal(callbacks,1);
 }finally{fs.renameSync=originalRename;const absolute=path.resolve(root);if(path.dirname(absolute)!==path.resolve(os.tmpdir())||!path.basename(absolute).startsWith('verity-budget-windows-'))throw Error('Unsafe temporary cleanup');fs.rmSync(absolute,{recursive:true,force:true});}
});
