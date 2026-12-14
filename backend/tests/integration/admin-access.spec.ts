import {afterAll,afterEach,beforeAll,beforeEach,describe,expect,it,vi} from 'vitest';
import {Pool} from 'pg';
import {randomUUID} from 'node:crypto';
import express from 'express';
import request from 'supertest';
import guard from '../../../tests/harness/database-guard.cjs';
import {PgAdminAccessStore} from '../../src/infrastructure/admin/admin-access.store';
import {AdminAccessService} from '../../src/application/admin/admin-access.service';
import {AdminAccessController} from '../../src/infrastructure/http/controllers/admin-access.controller';
import {createAdminAccessRoutes} from '../../src/infrastructure/http/routes/admin-access.routes';
import {createRequireAdministrator} from '../../src/infrastructure/http/middleware/admin-auth.middleware';
import {createAdminOperationGuard} from '../../src/infrastructure/http/middleware/admin-operation.middleware';
import type {AdminIdentityAccount} from '../../src/application/admin/admin-access.types';

// Refuse any persistent or remote database before constructing a client.
const databaseUrl=guard.requireIntegrationDatabase({module:'verity',env:process.env});
const pool=new Pool({connectionString:databaseUrl,max:4}),store=new PgAdminAccessStore(pool);
const suffix=randomUUID(),ownerUid='admin-c-owner-'+suffix,readerUid='admin-c-reader-'+suffix;
const now=new Date('2026-12-14T12:00:00.000Z'),reason='Ensayo aislado de administración';
const accounts=new Map<string,AdminIdentityAccount>();
const identity={getUser:vi.fn(async(uid:string)=>{const a=accounts.get(uid);if(!a)throw Object.assign(Error('Missing fixture'),{code:'auth/user-not-found'});return structuredClone(a);}),updateUser:vi.fn(async(uid:string,value:{disabled:boolean})=>{accounts.get(uid)!.disabled=value.disabled;}),setCustomUserClaims:vi.fn(async(uid:string,claims:Record<string,unknown>)=>{accounts.get(uid)!.customClaims=structuredClone(claims);}),revokeRefreshTokens:vi.fn(async(uid:string)=>{accounts.get(uid)!.tokensValidAfterTime=new Date(now.getTime()+1000).toISOString();})};
const service=new AdminAccessService(store,identity,()=>now,10000,async()=>{});
const owner=()=>({token:{uid:ownerUid,admin:true,owner:true,auth_time:now.getTime()/1000,firebase:{sign_in_second_factor:'totp'}},account:accounts.get(ownerUid)!});
const authorize=createRequireAdministrator({verifyIdToken:async token=>token==='fixture-owner'?owner().token:{uid:readerUid,admin:false},getUser:identity.getUser});
const app=express();app.use(express.json({limit:'16kb'}));app.use('/api/admin',createAdminAccessRoutes(new AdminAccessController(service),authorize,createAdminOperationGuard({writesPerMinute:1000,concurrency:10})));
const read=(path:string)=>request(app).get('/api/admin'+path).set('Authorization','Bearer fixture-owner');
const post=(path:string,key=randomUUID())=>request(app).post('/api/admin/users/'+encodeURIComponent(readerUid)+'/'+path).set('Authorization','Bearer fixture-owner').set('Idempotency-Key',key);
const patch=(key=randomUUID())=>request(app).patch('/api/admin/users/'+encodeURIComponent(readerUid)+'/access').set('Authorization','Bearer fixture-owner').set('Idempotency-Key',key);
const body=async(extra:object={})=>({expectedVersion:(await read('/users/'+encodeURIComponent(readerUid)+'/access')).body.data.version,reason,...extra});
async function cleanup(){
 await pool.query('UPDATE admin_authority_state SET active_operation_id=NULL WHERE id=$1 AND active_operation_id IN (SELECT id FROM admin_operations WHERE actor_uid=$2)',['global',ownerUid]);
 await pool.query('DELETE FROM admin_operations WHERE actor_uid=$1',[ownerUid]);
 await pool.query('DELETE FROM admin_user_access WHERE user_id = ANY($1::text[])',[[readerUid,ownerUid]]);
}
beforeAll(async()=>{for(const profileUid of [readerUid,ownerUid])await pool.query('INSERT INTO users (id,email,subscription_plan,preferences,"usageStats","createdAt","updatedAt") VALUES ($1,$2,$3::"SubscriptionPlan",$4::jsonb,$5::jsonb,NOW(),NOW())',[profileUid,profileUid+'@example.invalid','FREE',JSON.stringify({entitlements:{deepAnalysis:false}}),JSON.stringify({articlesAnalyzed:7,chatMessages:3,cost:0.1,internalReservations:{retained:true}})]);});
beforeEach(async()=>{await cleanup();await pool.query('UPDATE users SET subscription_plan=$2::"SubscriptionPlan",preferences=$3::jsonb WHERE id = ANY($1::text[])',[[readerUid,ownerUid],'FREE',JSON.stringify({entitlements:{deepAnalysis:false}})]);accounts.clear();accounts.set(ownerUid,{uid:ownerUid,disabled:false,customClaims:{admin:true,owner:true}});accounts.set(readerUid,{uid:readerUid,disabled:false,customClaims:{retained:'fixture'}});identity.getUser.mockClear();identity.updateUser.mockClear();identity.setCustomUserClaims.mockClear();identity.revokeRefreshTokens.mockClear();});
afterEach(cleanup);
afterAll(async()=>{await cleanup();await pool.query('DELETE FROM users WHERE id = ANY($1::text[])',[[readerUid,ownerUid]]);await pool.end();});

describe('administrative changes with real disposable PostgreSQL and fixture identity',()=>{
 it('owner self-access persists one audited overlay without changing claims, base or consumed usage',async()=>{
  const path='/api/admin/users/'+encodeURIComponent(ownerUid)+'/access';
  const before=(await pool.query('SELECT subscription_plan,preferences,"usageStats" FROM users WHERE id=$1',[ownerUid])).rows;
  const accountBefore=structuredClone(accounts.get(ownerUid));
  const initial=await read('/users/'+encodeURIComponent(ownerUid)+'/access');
  const key=randomUUID(),payload={expectedVersion:initial.body.data.version,reason,plan:'PREMIUM',deepAnalysis:true,startsAt:now.toISOString(),expiresAt:new Date(now.getTime()+60000).toISOString()};
  const ownPatch=()=>request(app).patch(path).set('Authorization','Bearer fixture-owner').set('Idempotency-Key',key);
  const result=await ownPatch().send(payload),replay=await ownPatch().send(payload);
  expect(result.status).toBe(200);expect(result.body.data).toMatchObject({status:'COMPLETED',actorUid:ownerUid,targetUid:ownerUid,before:{plan:'FREE',owner:true,admin:true},after:{plan:'PREMIUM',deepAnalysis:true,owner:true,admin:true}});
  expect(replay.status).toBe(200);expect(replay.body.data.id).toBe(result.body.data.id);
  expect((await ownPatch().send({...payload,plan:'FREE'})).status).toBe(409);
  expect((await request(app).patch(path).set('Authorization','Bearer fixture-owner').set('Idempotency-Key',randomUUID()).send({...payload,plan:'FREE'})).status).toBe(409);
  expect((await pool.query('SELECT subscription_plan,preferences,"usageStats" FROM users WHERE id=$1',[ownerUid])).rows).toEqual(before);
  expect(accounts.get(ownerUid)).toEqual(accountBefore);expect(identity.setCustomUserClaims).not.toHaveBeenCalled();expect(identity.updateUser).not.toHaveBeenCalled();expect(identity.revokeRefreshTokens).not.toHaveBeenCalled();
  expect((await pool.query('SELECT count(*)::text AS count FROM admin_operations WHERE actor_uid=$1',[ownerUid])).rows[0].count).toBe('1');
  expect((await read('/users/'+encodeURIComponent(ownerUid)+'/access')).body.data).toMatchObject({basePlan:'FREE',plan:'PREMIUM',deepAnalysis:true,owner:true,admin:true});
  const audit=await read('/audit?limit=100');expect(audit.body.data.items.some((x:{id:string})=>x.id===result.body.data.id)).toBe(true);expect(await store.isReady()).toBe(true);
 });
 it.each(['status','revoke-sessions','administration'] as const)('owner self %s remains protected with no audit dispatch or identity write',async action=>{
  const initial=await read('/users/'+encodeURIComponent(ownerUid)+'/access');
  const fields=action==='status'?{disabled:true}:action==='administration'?{admin:false,capabilities:[]}:{};
  const result=await request(app).post('/api/admin/users/'+encodeURIComponent(ownerUid)+'/'+action).set('Authorization','Bearer fixture-owner').set('Idempotency-Key',randomUUID()).send({expectedVersion:initial.body.data.version,reason,...fields});
  expect(result.status).toBe(409);expect(result.body.error.code).toBe('OWNER_PROTECTED');expect(accounts.get(ownerUid)!.customClaims).toMatchObject({admin:true,owner:true});
  expect(identity.updateUser).not.toHaveBeenCalled();expect(identity.setCustomUserClaims).not.toHaveBeenCalled();expect(identity.revokeRefreshTokens).not.toHaveBeenCalled();expect((await pool.query('SELECT count(*)::text AS count FROM admin_operations WHERE actor_uid=$1',[ownerUid])).rows[0].count).toBe('0');
 });

 it('GET does not create profiles and a temporal overlay preserves base/counters/reservations',async()=>{
  const before=await pool.query('SELECT subscription_plan,"usageStats" FROM users WHERE id=$1',[readerUid]);
  const count=await pool.query('SELECT count(*)::text AS count FROM users');
  expect((await read('/authority')).status).toBe(200);expect((await read('/users/'+readerUid+'/access')).status).toBe(200);
  expect((await pool.query('SELECT count(*)::text AS count FROM users')).rows).toEqual(count.rows);
  const r=await patch().send(await body({plan:'PREMIUM',deepAnalysis:true,startsAt:now.toISOString(),expiresAt:new Date(now.getTime()+60000).toISOString()}));
  expect(r.status).toBe(200);expect(r.body.data).toMatchObject({status:'COMPLETED',before:{plan:'FREE'},after:{plan:'PREMIUM',deepAnalysis:true}});
  expect((await pool.query('SELECT subscription_plan,"usageStats" FROM users WHERE id=$1',[readerUid])).rows).toEqual(before.rows);
  expect(await store.isReady()).toBe(true);expect((await read('/operations/'+r.body.data.id)).body.data.status).toBe('COMPLETED');
  const audit=await read('/audit?limit=100');expect(audit.body.data.items.some((x:{id:string})=>x.id===r.body.data.id)).toBe(true);expect(JSON.stringify(audit.body)).not.toMatch(/payloadHash|idempotencyKey|internalReservations|retained/);
 });
 it('replays a completed attempt and rejects changed payload or stale versions without duplicate rows',async()=>{
  const key=randomUUID(),p=await body({disabled:true}),a=await post('status',key).send(p),b=await post('status',key).send(p);expect(a.status).toBe(200);expect(b.body.data.id).toBe(a.body.data.id);expect(identity.updateUser).toHaveBeenCalledOnce();expect((await post('status',key).send({...p,disabled:false})).status).toBe(409);expect((await post('status').send({...p,disabled:false})).status).toBe(409);expect((await pool.query('SELECT count(*)::text AS count FROM admin_operations WHERE actor_uid=$1',[ownerUid])).rows[0].count).toBe('1');
 });
 it('confirmed session revocation is distinct from account blocking and uses an advanced cutoff',async()=>{
  const r=await post('revoke-sessions').send(await body());expect(r.status).toBe(200);expect(r.body.data.status).toBe('COMPLETED');expect(accounts.get(readerUid)!.disabled).toBe(false);expect(identity.updateUser).not.toHaveBeenCalled();expect(identity.revokeRefreshTokens).toHaveBeenCalledOnce();
 });
 it('two owner-targeting requests cannot remove the last authority',async()=>{
  accounts.get(readerUid)!.customClaims={admin:true,owner:true};const p=await body({admin:false,capabilities:[]});const responses=await Promise.all([post('administration').send(p),post('administration').send(p)]);expect(responses.every(r=>[409,503].includes(r.status))).toBe(true);expect(accounts.get(readerUid)!.customClaims).toMatchObject({admin:true,owner:true});expect(identity.setCustomUserClaims).not.toHaveBeenCalled();expect((await pool.query('SELECT count(*)::text AS count FROM admin_operations WHERE actor_uid=$1',[ownerUid])).rows[0].count).toBe('0');
 });
 it('a concurrent self-service base update is not overwritten by an older administrative version',async()=>{
  const p=await body({plan:'PREMIUM',startsAt:now.toISOString(),expiresAt:null});
  const writer=await pool.connect();await writer.query('BEGIN');await writer.query('UPDATE users SET subscription_plan=$2::"SubscriptionPlan" WHERE id=$1',[readerUid,'PREMIUM']);
  let committed=false;
  try {const changing=patch().send(p).then(r=>r);await vi.waitFor(async()=>expect((await pool.query('SELECT count(*)::text AS count FROM admin_operations WHERE actor_uid=$1',[ownerUid])).rows[0].count).toBe('1'));await writer.query('COMMIT');committed=true;const r=await changing;expect(r.status).toBe(409);expect(r.body.data.status).toBe('FAILED');expect(r.body.data.resultCode).toBe('VERSION_CONFLICT');expect((await pool.query('SELECT count(*)::text AS count FROM admin_user_access WHERE user_id=$1',[readerUid])).rows[0].count).toBe('0');expect((await pool.query('SELECT subscription_plan::text AS plan FROM users WHERE id=$1',[readerUid])).rows[0].plan).toBe('PREMIUM');expect(await store.isReady()).toBe(true);}
  finally {if(!committed)await writer.query('ROLLBACK');writer.release();}
 });
 it('a lost PostgreSQL session does not erase durable intent or authorize the next operation',async()=>{
  // The terminated backend PID is obtained from this new max=1 test pool, never discovered by enumeration.
  const ownPool=new Pool({connectionString:databaseUrl,max:1});ownPool.on('error',()=>{});
  const ownConnection=await ownPool.connect(),pid=(await ownConnection.query<{pid:number}>('SELECT pg_backend_pid() AS pid')).rows[0]!.pid;ownConnection.release();
  const ownStore=new PgAdminAccessStore(ownPool);let operationId='';
  try {await ownStore.coordinated(async session=>{const before=(await service.access(owner(),readerUid)).data;const op=await session.beginIntent({actorUid:ownerUid,targetUid:readerUid,action:'status',reason,payloadHash:'a'.repeat(64),idempotencyKey:randomUUID(),before});operationId=op.id;await pool.query('SELECT pg_terminate_backend($1) AS terminated',[pid]);await expect(session.checkpoint(op.id)).rejects.toThrow();});expect(await store.isReady()).toBe(false);const durable=await store.getOperation(operationId);expect(durable).toMatchObject({status:'PENDING',before:{uid:readerUid}});expect((await post('status').send(await body({disabled:true}))).status).toBe(503);expect(identity.updateUser).not.toHaveBeenCalled();expect((await read('/operations/'+operationId)).body.data.status).toBe('PENDING');}
  finally {await ownPool.end();}
 });
});
