import {beforeEach,describe,expect,it,vi} from 'vitest';
import {usageDatabase,usageUser} from '../../helpers/usage-database';
const {schedule}=vi.hoisted(()=>({schedule:vi.fn()}));
vi.mock('node-cron',()=>({default:{schedule}}));
import {QuotaResetJob} from '../../../src/infrastructure/jobs/quota-reset.job';
describe('monthly quota rollover job',()=>{
 beforeEach(()=>{vi.clearAllMocks();schedule.mockImplementation(()=>({stop:vi.fn(),destroy:vi.fn()}));});
 it('legacy daily reset is inert and cannot erase monthly analysis usage',async()=>{
  const db=usageDatabase({'u':usageUser('u',{articlesAnalyzed:8})});const job=new QuotaResetJob(db.client);
  expect(await job.runDailyReset()).toBe(0);expect(db.transaction).not.toHaveBeenCalled();expect(db.rows.get('u').usageStats.articlesAnalyzed).toBe(8);
 });
 it('rolls over expired periods under the same row lock while preserving unrelated JSON',async()=>{
  const db=usageDatabase({'u':usageUser('u',{articlesAnalyzed:8,chatMessages:2,custom:'keep',_quota:{period:'2026-10',reservations:{}}})});
  const job=new QuotaResetJob(db.client);expect(await job.runMonthlyReset(new Date('2026-11-01T00:00:00Z'))).toBe(1);
  expect(db.rows.get('u').usageStats).toMatchObject({articlesAnalyzed:0,chatMessages:0,custom:'keep',_quota:{period:'2026-11'}});
  expect(db.query.mock.calls[0][0].sql).toContain('FOR UPDATE');
 });
 it('repeating a job in the current period preserves current usage',async()=>{
  const db=usageDatabase({'u':usageUser('u',{articlesAnalyzed:8,chatMessages:2,_quota:{period:'2026-11',reservations:{}}})});
  const job=new QuotaResetJob(db.client);expect(await job.runMonthlyReset(new Date('2026-11-01T00:00:00Z'))).toBe(0);expect(db.rows.get('u').usageStats.articlesAnalyzed).toBe(8);
 });
 it('schedules only a monthly UTC task and does not duplicate it',()=>{
  const db=usageDatabase({}),job=new QuotaResetJob(db.client);job.start();job.start();
  expect(schedule).toHaveBeenCalledTimes(1);expect(schedule).toHaveBeenCalledWith('0 0 1 * *',expect.any(Function),{timezone:'UTC'});
  job.stop();expect(schedule.mock.results[0].value.stop).toHaveBeenCalledOnce();expect(schedule.mock.results[0].value.destroy).toHaveBeenCalledOnce();
 });
 it('reports failures without falsely resetting user data',async()=>{
  const db=usageDatabase({'u':usageUser('u',{articlesAnalyzed:8})});db.query.mockRejectedValueOnce(Error('private failure'));const spy=vi.spyOn(console,'error').mockImplementation(()=>{});
  try{expect(await new QuotaResetJob(db.client).runMonthlyReset()).toBe(0);expect(spy).toHaveBeenCalledWith('[QuotaResetJob] Monthly rollover failed');expect(db.rows.get('u').usageStats.articlesAnalyzed).toBe(8);}finally{spy.mockRestore();}
 });
 it('propagates schedule failures so startup can report an unavailable task',()=>{
  schedule.mockImplementationOnce(()=>{throw Error('schedule failed');});expect(()=>new QuotaResetJob(usageDatabase({}).client).start()).toThrow('schedule failed');
 });
});
