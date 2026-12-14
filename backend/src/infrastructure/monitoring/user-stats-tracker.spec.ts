import {beforeEach,describe,expect,it,vi} from 'vitest';
import {usageDatabase,usageUser} from '../../../tests/helpers/usage-database';
const {getClient}=vi.hoisted(()=>({getClient:vi.fn()}));
vi.mock('../persistence/prisma.client',()=>({getPrismaClient:getClient}));
import {UserStatsTracker} from './user-stats-tracker';
describe('UserStatsTracker atomic monthly writers',()=>{
 let db:ReturnType<typeof usageDatabase>;
 beforeEach(()=>{vi.clearAllMocks();db=usageDatabase({'u':usageUser('u',{articlesAnalyzed:2,chatMessages:1,searchesPerformed:3,custom:{keep:true}})});getClient.mockReturnValue(db.client);});
 it('preserves different counters and unrelated JSON during parallel updates',async()=>{
  await Promise.all([UserStatsTracker.incrementArticlesAnalyzed('u',3),UserStatsTracker.incrementSearches('u',2),UserStatsTracker.incrementChatMessages('u')]);
  expect(db.rows.get('u').usageStats).toMatchObject({articlesAnalyzed:5,chatMessages:2,searchesPerformed:5,custom:{keep:true}});
  expect(db.query.mock.calls.filter(([q])=>typeof q.sql==='string').every(([q])=>q.sql.includes('FOR UPDATE'))).toBe(true);
 });
 it('never resets the active month when called again by maintenance',async()=>{
  await UserStatsTracker.incrementSearches('u');await UserStatsTracker.resetMonthlyStats('u');
  expect(db.rows.get('u').usageStats.articlesAnalyzed).toBe(2);
 });
 it('fails closed if the user disappeared instead of inventing a counter',async()=>{
  await expect(UserStatsTracker.incrementArticlesAnalyzed('missing')).rejects.toMatchObject({httpStatusCode:401});expect(db.update).not.toHaveBeenCalled();
 });
 it('rejects invalid increments without changing stored data',async()=>{
  await expect(UserStatsTracker.incrementChatMessages('u',-1)).rejects.toMatchObject({httpStatusCode:400});expect(db.update).not.toHaveBeenCalled();
 });
 it('surfaces accounting failure and preserves all counters',async()=>{
  db.query.mockRejectedValueOnce(Error('private database error'));
  await expect(UserStatsTracker.incrementSearches('u')).rejects.toMatchObject({httpStatusCode:503,message:'Usage accounting unavailable'});
  expect(db.rows.get('u').usageStats.articlesAnalyzed).toBe(2);
 });
});
