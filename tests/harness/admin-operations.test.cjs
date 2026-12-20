'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {randomUUID}=require('node:crypto');
const {store,requireDispatch}=require('../../tools/local/admin-operations.cjs');
const env={VERITY_LOCAL_PERSISTENT:'true',VERITY_AI_ENABLED:'true',VERITY_UAT_OFFLINE_AI:'false'};
const base={reason:'Ensayo local controlado',expectedVersion:0};
const limits={...base,action:'limits',freeAnalysis:30,freeChat:4,premiumAnalysis:200,premiumChat:10};
function fixture(t) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'verity-e-test-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const db=store(root);db.init();
  return {root,db,session:randomUUID(),actor:randomUUID(),key:randomUUID()};
}
test('private reasons never reach the local ledger',t=>{
  const {db,key,actor,session}=fixture(t);
  const initial=db.view();
  assert.throws(()=>db.submit(actor,key,{...limits,reason:'Correo lector@example.invalid'},session),{code:'VALIDATION_ERROR'});
  assert.deepEqual(db.view(),initial);
});
test('local policy is durable, bounded, versioned and idempotent',t=>{
  const {root,db,session,actor,key}=fixture(t);
  const initial=db.view();assert.deepEqual(initial.policy,initial.defaults);
  for (const freeAnalysis of [0,1.3,201,501,'300']) {
    assert.throws(()=>db.submit(actor,key,{...limits,freeAnalysis},session),{code:'VALIDATION_ERROR'});
  }
  const done=db.submit(actor,key,limits,session);
  assert.equal(done.status,'COMPLETED');
  assert.equal(done.before.freeChat,20);assert.equal(done.after.freeChat,4);
  assert.deepEqual(store(root).submit(actor,key,limits,session),done);
  assert.throws(()=>db.submit(actor,key,{...limits,reason:'otro motivo válido'},session),{code:'IDEMPOTENCY_CONFLICT'});
  assert.throws(()=>db.submit(actor,randomUUID(),limits,session),{code:'VERSION_CONFLICT'});
  const view=store(root).view();
  assert.equal(view.version,1);assert.equal(view.history.length,1);assert.equal(view.policy.premiumChat,10);
  assert.equal(JSON.stringify(view).includes(session),false);
  assert.equal(JSON.stringify(view).includes(key),false);
});
test('pause is checked at dispatch and cannot enable the offline provider',t=>{
  const {db,session,actor,key}=fixture(t);
  const pause={...base,action:'pause',paused:true};
  requireDispatch(env,db.read);
  db.submit(actor,key,pause,session);
  assert.throws(()=>requireDispatch(env,db.read),{code:'AI_BUDGET_UNAVAILABLE'});
  db.submit(actor,randomUUID(),{...pause,paused:false,expectedVersion:1},session);
  assert.throws(()=>requireDispatch({...env,VERITY_UAT_OFFLINE_AI:'true'},db.read));
  assert.throws(()=>requireDispatch({...env,VERITY_AI_ENABLED:'false'},db.read));
  requireDispatch(env,db.read);
});
test('backup waits through verification, prevents concurrent jobs and replays no work',async t=>{
  const {db,session,actor,key}=fixture(t);
  const command={...base,action:'backup'};
  const queued=db.submit(actor,key,command,session);
  assert.equal(queued.status,'PENDING');
  let release, calls=0;
  const tasks={backup:()=>{calls++;return new Promise(done=>{release=done;});}};
  const first=db.processOne(session,tasks);
  assert.equal(db.view().history[0].status,'RUNNING');
  assert.throws(()=>db.submit(actor,randomUUID(),command,session),{code:'OPERATION_IN_PROGRESS'});
  await db.processOne(session,tasks);
  assert.equal(calls,1);
  release(true);
  assert.equal((await first).status,'COMPLETED');
  assert.equal(db.submit(actor,key,command,session).id,queued.id);
  assert.throws(()=>db.submit(actor,randomUUID(),command,session),{code:'RATE_LIMITED'});
  await db.processOne(session,tasks);
  assert.equal(calls,1);
});
test('expired jobs never execute, uncertain work is never retried, preview has no delete path',async t=>{
  const {db,session,actor,key}=fixture(t);
  db.submit(actor,key,{...base,action:'backup'},session);
  let backups=0;
  await db.processOne(randomUUID(),{backup(){backups++;}});
  assert.equal(backups,0);assert.equal(db.view().history[0].status,'EXPIRED');
  db.submit(actor,randomUUID(),{...base,action:'preview'},session);
  const result=await db.processOne(session,{preview(){throw Error('private data');}});
  assert.equal(result.status,'REVIEW');assert.ok(!JSON.stringify(result).includes('private data'));
  assert.throws(()=>db.submit(actor,randomUUID(),{...base,action:'backup'},session),{code:'OPERATION_IN_PROGRESS'});
});
test('missing audit, lock contention and tampered policy fail closed',t=>{
  const {root,db,session,actor,key}=fixture(t);
  const dir=path.join(root,'admin-operations-v1');
  fs.writeFileSync(path.join(dir,'write.lock'),'busy');
  assert.throws(()=>db.submit(actor,key,limits,session),{code:'COORDINATION_UNAVAILABLE'});
  assert.equal(db.view().version,0);
  const file=path.join(dir,'state.json');
  fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('"freeAnalysis":500','"freeAnalysis":1'));
  assert.throws(()=>db.init(),{code:'AUDIT_UNAVAILABLE'});
  assert.throws(()=>requireDispatch(env,db.read));
  fs.unlinkSync(file);
  assert.throws(()=>db.init(),{code:'AUDIT_UNAVAILABLE'});
});

test('audit lock contention after a verified backup never repeats the backup', async t=>{
  const {root,db,session,actor,key}=fixture(t);
  const lock=path.join(root,'admin-operations-v1','write.lock');
  db.submit(actor,key,{...base,action:'backup'},session);
  let calls=0;
  const result=await db.processOne(session,{backup(){
    calls++;
    fs.writeFileSync(lock,'busy');
    setTimeout(()=>fs.unlinkSync(lock),10);
    return true;
  }});
  assert.equal(result.status,'COMPLETED');
  assert.equal(calls,1);
});
test('both budgeted dispatchers check the local pause before opening and before sending',async t=>{
  const operations=require('../../tools/local/admin-operations.cjs');
  const budget=require('../../tools/ops/lifetime-ai-budget.cjs');
  const guard=require('../../tools/test-budget/guard.cjs');
  const old=process.env.VERITY_LOCAL_PERSISTENT;
  t.after(()=>{if(old===undefined)delete process.env.VERITY_LOCAL_PERSISTENT;else process.env.VERITY_LOCAL_PERSISTENT=old;});
  process.env.VERITY_LOCAL_PERSISTENT='true';
  const {db,session,actor}=fixture(t);
  t.mock.method(operations,'requireDispatch',()=>requireDispatch(env,db.read));
  const pause=paused=>db.submit(actor,randomUUID(),{...base,action:'pause',paused,expectedVersion:db.view().version},session);
  for(const [send,input] of [
    [budget.dispatchVerityFlash,{model:'gemini-2.5-flash',grounding:false,payload:{text:'test'},maxOutputTokens:budget.VERITY_GEMINI_MAX_OUTPUT_TOKENS}],
    [budget.dispatchMbaGemini,{model:'gemini-2.5-flash',prompt:'test',maxOutputTokens:2000}],
  ]) {
    let opens=0,calls=0;
    const dispatch=()=>send(input,()=>calls++,{openBudget(){
      opens++;
      return {inspect:()=>({authorizationId:guard.AUTHORIZATION_ID,capMicrosEUR:4000000,
        reservedMicrosEUR:budget.CARRY_FORWARD_MICROS_EUR,remainingMicrosEUR:4000000-budget.CARRY_FORWARD_MICROS_EUR}),
        dispatch(_request,callback){pause(true);return callback();}};
    }});
    pause(true);
    await assert.rejects(dispatch(),{code:'AI_BUDGET_UNAVAILABLE'});
    assert.equal(opens,0);
    pause(false);
    await assert.rejects(dispatch(),{code:'AI_BUDGET_UNAVAILABLE'});
    assert.equal(opens,1);
    assert.equal(db.view().policy.paused,true);
    assert.equal(calls,0);
    pause(false);
  }
});
