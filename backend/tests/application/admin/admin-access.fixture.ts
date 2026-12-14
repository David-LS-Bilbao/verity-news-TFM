import { vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { AdminAccessService } from '../../../src/application/admin/admin-access.service';
import { AdminAccessError, type AdminAccessStore, type AdminAccessSession, type AdminAccessProfile, type AdminIdentityAccount, type AdminIdentity, type StoredAdminOperation } from '../../../src/application/admin/admin-access.types';
export const now = new Date('2026-12-14T12:00:00.000Z');
export const reason = 'Validación administrativa controlada';
export function actor(owner = true, capabilities: unknown = ['users.plan.write', 'users.status.write', 'users.sessions.revoke']): AdminIdentity {
 return { token: { uid: 'actor', admin: true, owner, adminCapabilities: capabilities, auth_time: now.getTime()/1000, firebase: { sign_in_second_factor: 'totp' } }, account: { uid: 'actor', disabled: false, customClaims: { admin: true, owner, adminCapabilities: capabilities } } };
}
export function fixture(timeout = 10000) {
 const profiles = new Map<string, AdminAccessProfile>([['reader', {uid:'reader',basePlan:'FREE',baseDeepAnalysis:false,override:null,revision:0}]]);
 const accounts = new Map<string, AdminIdentityAccount>([['actor',actor().account],['reader',{uid:'reader',disabled:false,customClaims:{tier:'unrelated',nested:{retained:true}}}]]);
 const operations = new Map<string, StoredAdminOperation>(); let barrier:string|null=null, locked=false;
 const events:string[]=[];
 const identity = {getUser:vi.fn(async(uid:string)=>{const u=accounts.get(uid);if(!u)throw Object.assign(Error('private identity'),{code:'auth/user-not-found'});return structuredClone(u);}),updateUser:vi.fn(async(uid:string,v:{disabled:boolean})=>{events.push('status');accounts.get(uid)!.disabled=v.disabled;}),setCustomUserClaims:vi.fn(async(uid:string,v:Record<string,unknown>)=>{events.push('claims');accounts.get(uid)!.customClaims=structuredClone(v);}),revokeRefreshTokens:vi.fn(async(uid:string)=>{events.push('revoke');accounts.get(uid)!.tokensValidAfterTime=new Date(now.getTime()+1000).toISOString();})};
 const session:AdminAccessSession={
  getProfile:vi.fn(async uid=>structuredClone(profiles.get(uid)??null)),findOperation:vi.fn(async(uid,key)=>[...operations.values()].find(v=>v.actorUid===uid&&v.idempotencyKey===key)??null),barrier:vi.fn(async()=>barrier),
  beginIntent:vi.fn(async input=>{events.push('intent');const value:StoredAdminOperation={...input,id:randomUUID(),status:'PENDING',createdAt:now.toISOString(),completedAt:null,resultCode:null,after:null};operations.set(value.id,value);barrier=value.id;return structuredClone(value);}),
  checkpoint:vi.fn(async id=>{if(barrier!==id)throw new AdminAccessError(503,'COORDINATION_UNAVAILABLE');}),
  saveOverride:vi.fn(async(uid,revision,override,base)=>{events.push('access');const old=profiles.get(uid)!;if(old.revision!==revision||old.basePlan!==base.plan||old.baseDeepAnalysis!==base.deepAnalysis)throw new AdminAccessError(409,'VERSION_CONFLICT');profiles.set(uid,{...old,override,revision:revision+1});}),
  complete:vi.fn(async(id,after)=>{events.push('complete');const value={...operations.get(id)!,after,status:'COMPLETED' as const,completedAt:now.toISOString(),resultCode:'COMPLETED'};operations.set(id,value);barrier=null;return value;}),
  fail:vi.fn(async(id,code,after)=>{const value={...operations.get(id)!,after,status:'FAILED' as const,completedAt:now.toISOString(),resultCode:code};operations.set(id,value);barrier=null;return value;}),
  uncertain:vi.fn(async(id,status,code,after)=>{const value={...operations.get(id)!,after,status,completedAt:now.toISOString(),resultCode:code};operations.set(id,value);return value;})};
 const store:AdminAccessStore={getProfile:session.getProfile,isReady:vi.fn(async()=>barrier===null),getOperation:vi.fn(async id=>operations.get(id)??null),listOperations:vi.fn(async(limit,cursor)=>[...operations.values()].filter(r=>!cursor||r.createdAt<cursor.createdAt||(r.createdAt===cursor.createdAt&&r.id<cursor.id)).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||b.id.localeCompare(a.id)).slice(0,limit)),coordinated:vi.fn(async action=>{if(locked)throw new AdminAccessError(503,'COORDINATION_UNAVAILABLE');locked=true;try{return await action(session);}finally{locked=false;}})};
 const service=new AdminAccessService(store,identity,()=>now,timeout,async()=>{}),access=async()=>(await service.access(actor(),'reader')).data,request=async(extra:object={})=>({expectedVersion:(await access()).version,reason,...extra});
 return{service,identity,accounts,profiles,operations,store,session,events,access,request,barrier:()=>barrier};
}
