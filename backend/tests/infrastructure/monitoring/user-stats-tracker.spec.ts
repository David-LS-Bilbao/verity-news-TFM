import {beforeEach,describe,expect,it,vi} from 'vitest';
import {usageDatabase,usageUser} from '../../helpers/usage-database';
const {getClient}=vi.hoisted(()=>({getClient:vi.fn()}));
vi.mock('../../../src/infrastructure/persistence/prisma.client',()=>({getPrismaClient:getClient}));
import {UserStatsTracker} from '../../../src/infrastructure/monitoring/user-stats-tracker';
describe('personal usage reservations through tracker',()=>{
 let db:ReturnType<typeof usageDatabase>;
 beforeEach(()=>{vi.clearAllMocks();db=usageDatabase({'a':usageUser('a'),'b':usageUser('b',{articlesAnalyzed:17,chatMessages:2})});getClient.mockReturnValue(db.client);});
 it('counts the reservation once and never increments again on successful settlement',async()=>{
  const reservation=await UserStatsTracker.reserveUsage('a','analysis','request-1','article');
  await UserStatsTracker.completeUsage(reservation);await UserStatsTracker.completeUsage(reservation);
  expect(db.rows.get('a').usageStats.articlesAnalyzed).toBe(1);
 });
 it('does not expose another users aggregate or private reservation metadata',async()=>{
  await UserStatsTracker.reserveUsage('a','analysis','request-1','article');
  const a=await UserStatsTracker.getPersonalUsage('a'),b=await UserStatsTracker.getPersonalUsage('b');
  expect(a.usageStats.articlesAnalyzed).toBe(1);expect(b.usageStats.articlesAnalyzed).toBe(17);
  expect(a.quota.analysis.pending).toBe(1);expect(a.session).toBeNull();expect(a.tokens).toBeNull();expect(a.cost).toBeNull();
  expect(JSON.stringify(a)).not.toContain('_quota');expect(JSON.stringify(a)).not.toContain('request-1');
 });
 it('known no-provider failures may release once and be retried safely',async()=>{
  const reservation=await UserStatsTracker.reserveUsage('a','analysis','request-1','article');
  await UserStatsTracker.releaseUsage(reservation);await UserStatsTracker.releaseUsage(reservation);
  expect(db.rows.get('a').usageStats.articlesAnalyzed).toBe(0);
  await UserStatsTracker.reserveUsage('a','analysis','request-1','article');expect(db.rows.get('a').usageStats.articlesAnalyzed).toBe(1);
 });
 it('unresolved attempts survive a fresh report and block replay',async()=>{
  await UserStatsTracker.reserveUsage('a','chat','request-1','question');
  await expect(UserStatsTracker.reserveUsage('a','chat','request-1','question')).rejects.toMatchObject({httpStatusCode:409});
  expect((await UserStatsTracker.getPersonalUsage('a')).quota.chat).toMatchObject({used:1,pending:1});
 });
 it('keeps pre-existing legacy usage when adopting a period',async()=>{
  await UserStatsTracker.resetMonthlyStats('b');expect(db.rows.get('b').usageStats).toMatchObject({articlesAnalyzed:17,chatMessages:2});
 });
});
