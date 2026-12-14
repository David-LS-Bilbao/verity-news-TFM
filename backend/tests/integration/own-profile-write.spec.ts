import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import guard from '../../../tests/harness/database-guard.cjs';
import { withOwnProfileLock } from '../../src/infrastructure/admin/own-profile-write';
const databaseUrl=guard.requireIntegrationDatabase({module:'verity',env:process.env});
const prisma=new PrismaClient({adapter:new PrismaPg({connectionString:databaseUrl})});
const uid='own-profile-fixture-'+randomUUID();
function deferred(){let resolve!:()=>void;return{promise:new Promise<void>(r=>{resolve=r;}),resolve:()=>resolve()};}
beforeAll(async()=>{await prisma.user.create({data:{id:uid,email:uid+'@example.invalid',preferences:{theme:'dark',categories:['ciencia'],entitlements:{deepAnalysis:false}},usageStats:{articlesAnalyzed:8,cost:0.03,_quota:{preserved:true}}}});});
afterAll(async()=>{await prisma.user.deleteMany({where:{id:uid}});await prisma.$disconnect();});
describe('own profile PostgreSQL writer coordination',()=>{
 it('retains a concurrent settings edit and promo grant while preserving consumption',async()=>{
  const entered=deferred(),release=deferred(),before=await prisma.user.findUniqueOrThrow({where:{id:uid}});let secondEntered=false;
  const first=withOwnProfileLock(prisma,uid,async(tx,current)=>{entered.resolve();await release.promise;await tx.user.update({where:{id:uid},data:{preferences:{...(current.preferences as Record<string,never>),theme:'light'}}});});
  await entered.promise;
  const second=withOwnProfileLock(prisma,uid,async(tx,current)=>{secondEntered=true;expect(current.preferences).toMatchObject({theme:'light'});await tx.user.update({where:{id:uid},data:{preferences:{...(current.preferences as Record<string,never>),entitlements:{deepAnalysis:true}}}});});
  // The promise cannot enter while the first DB transaction owns the row.
  await new Promise(resolve=>setTimeout(resolve,30));expect(secondEntered).toBe(false);release.resolve();await Promise.all([first,second]);
  const after=await prisma.user.findUniqueOrThrow({where:{id:uid}});expect(after.preferences).toMatchObject({theme:'light',categories:['ciencia'],entitlements:{deepAnalysis:true}});expect(after.usageStats).toEqual(before.usageStats);
 });
 it('rolls back base changes when effective policy readback fails before commit',async()=>{const before=await prisma.user.findUniqueOrThrow({where:{id:uid}});await expect(withOwnProfileLock(prisma,uid,async(tx)=>{await tx.user.update({where:{id:uid},data:{subscriptionPlan:'PREMIUM'}});throw Error('simulated unavailable policy readback');})).rejects.toThrow('simulated unavailable policy readback');expect(await prisma.user.findUniqueOrThrow({where:{id:uid}})).toEqual(before);});
});
