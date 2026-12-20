// Private V2 local control state. Only the manager initializes it or executes queued work.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {randomUUID, createHash} = require('node:crypto');
const {isSafeReason, visibleReason} = require('../admin/reason.cjs');
const settings = require('./settings.cjs');
const defaults = Object.freeze({freeAnalysis:500, freeChat:20, premiumAnalysis:5000, premiumChat:200, paused:false});
const schema = 'verity-local-operations/v1';
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const issue = code => Object.assign(Error('Local operation unavailable'), {code});
const failure = () => issue('AUDIT_UNAVAILABLE');
const keys = Object.keys(defaults);
function validate(policy) {
  if (!policy || typeof policy.paused !== 'boolean' || Object.keys(policy).length !== keys.length ||
      keys.slice(0,4).some(k => !Number.isSafeInteger(policy[k]) || policy[k]<1 || policy[k]>defaults[k]) ||
      policy.freeAnalysis>policy.premiumAnalysis || policy.freeChat>policy.premiumChat) throw issue('VALIDATION_ERROR');
}
function store(root) {
  const dir = path.join(root,'admin-operations-v1');
  const file = path.join(dir,'state.json');
  const lock = path.join(dir,'write.lock');
  function locked(fn) {
    try { fs.writeFileSync(lock,String(process.pid),{flag:'wx',mode:0o600}); }
    catch { throw issue('COORDINATION_UNAVAILABLE'); }
    try { return fn(); } finally { fs.unlinkSync(lock); }
  }
  function read() {
    try {
      const info=fs.lstatSync(file);
      if (!info.isFile() || info.size>16*1024*1024 || fs.lstatSync(dir).isSymbolicLink()) throw failure();
      const {state,checksum}=JSON.parse(fs.readFileSync(file,'utf8'));
      if (state.schema!==schema || digest(state)!==checksum || !Number.isSafeInteger(state.version) ||
          state.version<0 || !Array.isArray(state.events) || state.events.length>2000) throw failure();
      validate(state.policy);
      return state;
    } catch { throw failure(); }
  }
  function save(state) {
    const next=file+'.'+randomUUID();
    const fd=fs.openSync(next,'wx',0o600);
    try {
      fs.writeFileSync(fd,JSON.stringify({state,checksum:digest(state)})+'\n');
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
    fs.renameSync(next,file);
    const persisted=read();
    if (digest(persisted)!==digest(state)) throw failure();
    return persisted;
  }
  function init() {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir,{mode:0o700});
      save({schema,version:0,policy:defaults,changedAt:null,events:[]});
    }
    return read();
  }
  function summary(event) {
    const {id,actorUid,action,reason,version,before,after,startedAt,finishedAt,status}=event;
    return {id,actorUid,action,reason:visibleReason(reason),version,before,after,startedAt,finishedAt,status};
  }
  function view() {
    const {version,policy,changedAt,events}=read();
    return {version,policy,changedAt,defaults,history:events.slice(-50).reverse().map(summary)};
  }
  function submit(actorUid,key,input,session) {
    if (!isSafeReason(input?.reason)) throw issue('VALIDATION_ERROR');
    return locked(()=>{
      const state=read(), {action,reason,expectedVersion}=input;
      const fingerprint=digest(input);
      const old=state.events.find(e=>e.actorUid===actorUid && e.key===key);
      if (old) {
        if (old.fingerprint!==fingerprint) throw issue('IDEMPOTENCY_CONFLICT');
        return summary(old);
      }
      if (state.version!==expectedVersion) throw issue('VERSION_CONFLICT');
      if (state.events.length>=2000 || state.events.some(e=>e.status==='INTENT')) throw failure();
      const event={id:randomUUID(),actorUid,key,fingerprint,action,reason,version:state.version,
        startedAt:new Date().toISOString(),finishedAt:null,status:'INTENT',before:null,after:null};
      if (action==='backup' || action==='preview') {
        const previous=state.events.filter(e=>e.action===action).at(-1);
        if (state.events.some(e=>['PENDING','RUNNING','REVIEW'].includes(e.status))) throw issue('OPERATION_IN_PROGRESS');
        if (previous && Date.now()-Date.parse(previous.startedAt)<(action==='backup'?600000:60000)) throw issue('RATE_LIMITED');
        event.status='PENDING';
        event.session=session;
        state.events.push(event);
        return summary(save(state).events.at(-1));
      }
      if (!['limits','pause'].includes(action)) throw issue('VALIDATION_ERROR');
      const next=action==='pause' ? {...state.policy,paused:input.paused} :
        {...state.policy,freeAnalysis:input.freeAnalysis,freeChat:input.freeChat,
          premiumAnalysis:input.premiumAnalysis,premiumChat:input.premiumChat};
      validate(next);
      if (keys.every(k=>state.policy[k]===next[k])) throw issue('NO_CHANGE');
      event.before=state.policy;
      event.after=next;
      state.events.push(event);
      save(state); // Durable intent precedes activation. Failure leaves an explicit barrier.
      state.policy=next;
      state.changedAt=event.finishedAt=new Date().toISOString();
      event.version=++state.version;
      event.status='COMPLETED';
      return summary(save(state).events.at(-1));
    });
  }
  async function processOne(session, tasks) {
    const current=locked(()=>{
      const state=read();
      const job=state.events.find(e=>e.status==='PENDING' || e.status==='RUNNING');
      if (!job) return;
      if (job.session!==session) {
        job.status=job.status==='RUNNING'?'REVIEW':'EXPIRED';
        job.finishedAt=new Date().toISOString();
        save(state);
        return;
      }
      if (job.status!=='PENDING') return;
      if (!['backup','preview'].includes(job.action)) throw failure();
      job.status='RUNNING';
      save(state);
      return job;
    });
    if (!current) return;
    let status='REVIEW';
    try {
      const ok=current.action==='backup' ? await tasks.backup() : await tasks.preview();
      if (ok===true) status='COMPLETED';
    } catch (error) {
      if (error?.code==='BACKUP_IN_PROGRESS') status='BUSY';
    }
    const finish=()=>locked(()=>{
      const state=read(),job=state.events.find(e=>e.id===current.id);
      if (job?.status!=='RUNNING' || job.session!==session) throw failure();
      job.finishedAt=new Date().toISOString();
      job.status=status;
      save(state);
      return summary(job);
    });
    // Only retry acquisition of the audit lock, never the underlying maintenance task.
    for (let attempt=0;;attempt++) {
      try { return finish(); }
      catch (error) {
        if (error?.code!=='COORDINATION_UNAVAILABLE' || attempt>=5) throw error;
        await new Promise(resolve=>setTimeout(resolve,25 * (attempt+1)));
      }
    }
  }
  return {init,view,submit,processOne,read};
}
function active(env=process.env) {
  if (env.VERITY_LOCAL_PERSISTENT!=='true') throw issue('COORDINATION_UNAVAILABLE');
  settings.requireLocalDatabase('verity',env);
  settings.session(env.VERITY_UAT_SESSION,{env});
  return store(settings.paths(env).root);
}
function requireDispatch(env=process.env, load=()=>store(settings.paths(env).root).read()) {
  if (env.VERITY_LOCAL_PERSISTENT!=='true') return;
  const state=load();
  if (env.VERITY_AI_ENABLED!=='true' || env.VERITY_UAT_OFFLINE_AI!=='false' ||
      state.policy.paused!==false || state.events.some(e=>e.status==='INTENT')) throw issue('AI_BUDGET_UNAVAILABLE');
}
async function runMaintenance(root,session,env) {
  return store(root).processOne(session,{
    backup:async()=> (await require('./verify.cjs').takeBackup(env,{kind:'manual'})).verified===true,
    preview:async()=> (await require('./operations.cjs').retentionPreview(env)).mode==='preview',
  });
}
module.exports={store,active,requireDispatch,runMaintenance};
