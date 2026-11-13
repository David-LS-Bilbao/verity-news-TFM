import {afterAll,beforeAll,beforeEach,describe,expect,it} from 'vitest';
import {randomUUID} from 'node:crypto';
import guard from '../../../tests/harness/database-guard.cjs';
import {getPrismaClient,closePrismaClient} from '../../src/infrastructure/persistence/prisma.client';
import {reserveMonthlyUsage,settleMonthlyUsage,incrementMonthlyUsage,rolloverMonthlyUsage,personalMonthlyUsage} from '../../src/infrastructure/monitoring/monthly-usage';
// Refuse imports into a destination selected through development defaults.
guard.requireIntegrationDatabase({module:'verity',env:process.env});
const prisma=getPrismaClient(),uid='quota-fixture-'+randomUUID(),other='quota-fixture-'+randomUUID();
const NOW=new Date('2026-11-13T12:00:00Z');
describe('monthly usage PostgreSQL row-lock concurrency',()=>{
 beforeAll(async()=>{await prisma.user.createMany({data:[{id:uid,email:uid+'@example.invalid',subscriptionPlan:'FREE',preferences:{entitlements:{deepAnalysis:true}}},{id:other,email:other+'@example.invalid',subscriptionPlan:'FREE',preferences:{entitlements:{deepAnalysis:true}}}]});});
 beforeEach(async()=>{await prisma.user.updateMany({where:{id:{in:[uid,other]}},data:{usageStats:{articlesAnalyzed:0,chatMessages:0,searchesPerformed:0,keep:{fixture:true}}}});});
 afterAll(async()=>{await prisma.user.deleteMany({where:{id:{in:[uid,other]}}});await closePrismaClient();});
 it('admits exactly one concurrent request at the final monthly slot',async()=>{
  await prisma.user.update({where:{id:uid},data:{usageStats:{articlesAnalyzed:499,chatMessages:2,keep:'unchanged'}}});
  const outcomes=await Promise.allSettled([reserveMonthlyUsage(uid,'analysis','final-a','article-a',NOW,prisma),reserveMonthlyUsage(uid,'analysis','final-b','article-b',NOW,prisma)]);
  expect(outcomes.filter(x=>x.status==='fulfilled')).toHaveLength(1);
  expect((outcomes.find(x=>x.status==='rejected')as PromiseRejectedResult).reason).toMatchObject({httpStatusCode:429});
  const report=await personalMonthlyUsage(uid,NOW,prisma);expect(report.quota.analysis).toMatchObject({used:500,pending:1,remaining:0});
  expect((await prisma.user.findUniqueOrThrow({where:{id:uid}})).usageStats).toMatchObject({chatMessages:2,keep:'unchanged'});
 });
 it('deduplicates the same request under contention without charging twice',async()=>{
  const outcomes=await Promise.allSettled([reserveMonthlyUsage(uid,'analysis','same-key','article',NOW,prisma),reserveMonthlyUsage(uid,'analysis','same-key','article',NOW,prisma)]);
  expect(outcomes.filter(x=>x.status==='fulfilled')).toHaveLength(1);
  expect((outcomes.find(x=>x.status==='rejected')as PromiseRejectedResult).reason).toMatchObject({httpStatusCode:409});
  expect((await personalMonthlyUsage(uid,NOW,prisma)).usageStats.articlesAnalyzed).toBe(1);
 });
 it('preserves parallel updates to different counters in the same JSON row',async()=>{
  await Promise.all([incrementMonthlyUsage(uid,'searchesPerformed',2,NOW,prisma),reserveMonthlyUsage(uid,'analysis','article','payload',NOW,prisma),reserveMonthlyUsage(uid,'chat','chat','message',NOW,prisma)]);
  expect((await personalMonthlyUsage(uid,NOW,prisma)).usageStats).toEqual({articlesAnalyzed:1,chatMessages:1,searchesPerformed:2});
  expect((await prisma.user.findUniqueOrThrow({where:{id:uid}})).usageStats).toMatchObject({keep:{fixture:true}});
 });
 it('rollover racing with a new reservation cannot erase the new month',async()=>{
  await prisma.user.update({where:{id:uid},data:{usageStats:{articlesAnalyzed:500,chatMessages:20,_quota:{period:'2026-10',reservations:{}}}}});
  await Promise.all([rolloverMonthlyUsage(uid,NOW,prisma),reserveMonthlyUsage(uid,'analysis','new-month','article',NOW,prisma)]);
  expect((await personalMonthlyUsage(uid,NOW,prisma)).usageStats).toMatchObject({articlesAnalyzed:1,chatMessages:0});
 });
 it('keeps unresolved usage persistent, releases only a proven no-provider attempt and isolates users',async()=>{
  const uncertain=await reserveMonthlyUsage(uid,'analysis','uncertain','article',NOW,prisma);
  expect((await personalMonthlyUsage(uid,NOW,prisma)).quota.analysis).toMatchObject({used:1,pending:1});
  const safe=await reserveMonthlyUsage(uid,'analysis','not-started','missing-article',NOW,prisma);
  await settleMonthlyUsage(safe,'not-started',NOW,prisma);await settleMonthlyUsage(safe,'not-started',NOW,prisma);
  expect((await personalMonthlyUsage(uid,NOW,prisma)).usageStats.articlesAnalyzed).toBe(1);
  await expect(reserveMonthlyUsage(uid,'analysis','uncertain','article',NOW,prisma)).rejects.toMatchObject({httpStatusCode:409});
  await reserveMonthlyUsage(other,'analysis','uncertain','article',NOW,prisma);
  await settleMonthlyUsage(uncertain,'consumed',NOW,prisma);
  expect((await personalMonthlyUsage(other,NOW,prisma)).usageStats.articlesAnalyzed).toBe(1);
 });
});
