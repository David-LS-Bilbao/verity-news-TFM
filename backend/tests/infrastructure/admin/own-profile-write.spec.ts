import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { withOwnProfileLock, type LockedOwnProfile } from '../../../src/infrastructure/admin/own-profile-write';
function profile(id='own-fixture'):LockedOwnProfile{return{id,email:'fixture@example.invalid',name:null,picture:null,location:null,subscriptionPlan:'FREE',preferences:{theme:'dark',categories:['ciencia'],entitlements:{deepAnalysis:false}},usageStats:{articlesAnalyzed:8,_quota:{preserved:true}},createdAt:new Date('2026-01-01T00:00:00Z'),updatedAt:new Date('2026-01-01T00:00:00Z')};}
function deferred(){let resolve!:()=>void;return{promise:new Promise<void>(r=>{resolve=r;}),resolve:()=>resolve()};}
/** Deterministic row-lock double, not a claim that unit tests prove PostgreSQL behavior. */
function engine(initial=profile()){
 let row=structuredClone(initial),tail=Promise.resolve();const queries:unknown[]=[],outside=vi.fn();
 const transaction=vi.fn(async action=>{
  const predecessor=tail,released=deferred();tail=released.promise;let before:LockedOwnProfile|undefined;
  const tx={
   $queryRaw:async(query:{strings:string[];values:unknown[]})=>{expect(query.strings.join('')).toMatch(/FROM "users" WHERE "id" = .* FOR UPDATE/);queries.push(query);await predecessor;before=structuredClone(row);return query.values[0]===row.id?[structuredClone(row)]:[];},
   user:{update:async({data}:{data:Partial<LockedOwnProfile>})=>{if(!before)throw Error('Mutation before locked read');Object.assign(row,data);return structuredClone(row);}},
  };
  try{return await action(tx);}catch(e){if(before)row=before;throw e;}finally{released.resolve();}
 });
 return{client:{$transaction:transaction,user:{update:outside}} as unknown as PrismaClient,read:()=>structuredClone(row),queries,transaction,outside};
}
describe('own profile transaction boundary',()=>{
 it('serializes competing preference writers and gives the second the committed current row',async()=>{
  const db=engine(),entered=deferred(),release=deferred();let secondEntered=false;const before=db.read();
  const first=withOwnProfileLock(db.client,before.id,async(tx,current)=>{entered.resolve();await release.promise;const prefs=current.preferences as Record<string,unknown>;await tx.user.update({where:{id:current.id},data:{preferences:{...prefs,theme:'light'}}});});
  await entered.promise;
  const second=withOwnProfileLock(db.client,before.id,async(tx,current)=>{secondEntered=true;expect(current.preferences).toMatchObject({theme:'light'});await tx.user.update({where:{id:current.id},data:{preferences:{...(current.preferences as Record<string,never>),entitlements:{deepAnalysis:true}}}});});
  await Promise.resolve();await Promise.resolve();expect(secondEntered).toBe(false);release.resolve();await Promise.all([first,second]);
  expect(db.read().preferences).toMatchObject({theme:'light',categories:['ciencia'],entitlements:{deepAnalysis:true}});expect(db.read().usageStats).toEqual(before.usageStats);expect(db.outside).not.toHaveBeenCalled();
 });
 it('rolls back a failed callback before the next writer reads the row',async()=>{const db=engine(),before=db.read();await expect(withOwnProfileLock(db.client,before.id,async(tx,current)=>{await tx.user.update({where:{id:current.id},data:{subscriptionPlan:'PREMIUM'}});throw Error('overlay readback failed');})).rejects.toThrow('overlay readback failed');await withOwnProfileLock(db.client,before.id,async(_tx,current)=>{expect(current.subscriptionPlan).toBe('FREE');});expect(db.read()).toEqual(before);});
 it('uses a parameter for the UID and a fixed query inside the transaction',async()=>{const uid="value' OR true --",db=engine(profile(uid));await withOwnProfileLock(db.client,uid,async(_tx,current)=>current.id);const query=db.queries[0] as {strings:string[];values:unknown[]};expect(query.values).toEqual([uid]);expect(query.strings.join('')).not.toContain(uid);expect(db.transaction).toHaveBeenCalledWith(expect.any(Function),{isolationLevel:'ReadCommitted',maxWait:5000,timeout:15000});});
 it('rejects invalid IDs before connecting or invoking a callback',async()=>{const db=engine(),work=vi.fn();for(const uid of ['', 'x'.repeat(129), 'a\u0000b'])await expect(withOwnProfileLock(db.client,uid,work)).rejects.toMatchObject({httpStatusCode:400});expect(db.transaction).not.toHaveBeenCalled();expect(work).not.toHaveBeenCalled();});
 it('does not recreate a removed profile or execute work for another row',async()=>{const db=engine(),work=vi.fn();await expect(withOwnProfileLock(db.client,'removed-profile',work)).rejects.toMatchObject({httpStatusCode:401});expect(work).not.toHaveBeenCalled();expect(db.outside).not.toHaveBeenCalled();});
});
