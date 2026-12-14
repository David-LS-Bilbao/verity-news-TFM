import { describe, expect, it, vi } from 'vitest';
const { defaultClient } = vi.hoisted(() => ({ defaultClient: vi.fn() }));
vi.mock('../../../src/infrastructure/persistence/prisma.client', () => ({ getPrismaClient: defaultClient }));
import { PrismaClient } from '@prisma/client';
import { reserveMonthlyUsage, settleMonthlyUsage, personalMonthlyUsage, incrementMonthlyUsage, rolloverMonthlyUsage } from '../../../src/infrastructure/monitoring/monthly-usage';
const NOW=new Date('2026-11-13T12:00:00Z');
function database(initial: Record<string,unknown>={}, access: Record<string,unknown>={}) {
 const rows=new Map<string,any>(Object.entries(initial));let tail=Promise.resolve();const queries:any[]=[];
 const client={$transaction:async(callback:any)=>{
  const previous=tail;let release!:()=>void;tail=new Promise<void>(resolve=>release=resolve);await previous;
  const snapshot=structuredClone(rows);
  try{return await callback({$queryRaw:async(query:any,...values:any[])=>{queries.push(query);if(Array.isArray(query)&&query.raw){const policy=access[values[0]];return policy?[structuredClone(policy)]:[];}const row=rows.get(query.values[0]);return row?[structuredClone(row)]:[];},user:{update:async({where,data}:any)=>{Object.assign(rows.get(where.id),structuredClone(data));return rows.get(where.id);}}});}
  catch(error){rows.clear();for(const [key,value]of snapshot)rows.set(key,value);throw error;}finally{release();}
 }} as unknown as PrismaClient;
 return{rows,queries,client};
}
const user=(stats:any={},plan='FREE')=>({id:'user-a',subscriptionPlan:plan,preferences:{entitlements:{deepAnalysis:true}},usageStats:stats});
describe('persistent monthly quota contract',()=>{
 it('reserves the final free analysis slot once across concurrent callers',async()=>{
  const db=database({'user-a':user({articlesAnalyzed:499,chatMessages:2,searchesPerformed:3,customField:'preserved'})});
  const outcomes=await Promise.allSettled([reserveMonthlyUsage('user-a','analysis','first','article-a',NOW,db.client),reserveMonthlyUsage('user-a','analysis','second','article-b',NOW,db.client)]);
  expect(outcomes.filter(x=>x.status==='fulfilled')).toHaveLength(1);
  expect((outcomes.find(x=>x.status==='rejected')as PromiseRejectedResult).reason.errorCode).toBe('QUOTA_EXCEEDED');
  expect(db.rows.get('user-a').usageStats).toMatchObject({articlesAnalyzed:500,currentMonthUsage:500,chatMessages:2,customField:'preserved'});
  expect(db.queries.filter(q=>typeof q.sql==='string').every(q=>q.sql.includes('FOR UPDATE'))).toBe(true);
 });
 it.each([['FREE',20],['PREMIUM',200]] as const)('enforces %s monthly chat quota including promo entitlement',async(plan,limit)=>{
  const db=database({'user-a':user({chatMessages:limit},plan)});
  await expect(reserveMonthlyUsage('user-a','chat','chat-1','question',NOW,db.client)).rejects.toMatchObject({errorCode:'QUOTA_EXCEEDED'});
 });
 it('reserves against the fresh stored plan rather than a stale client plan',async()=>{
  const db=database({'user-a':user({articlesAnalyzed:500},'FREE')});
  await expect(reserveMonthlyUsage('user-a','analysis','fresh','article',NOW,db.client)).rejects.toMatchObject({httpStatusCode:429});
 });
 it('never repeats a reserved or committed request and rejects conflicting fingerprints',async()=>{
  const db=database({'user-a':user()});const r=await reserveMonthlyUsage('user-a','analysis','same','article-a',NOW,db.client);
  for(const payload of ['article-a','different'])await expect(reserveMonthlyUsage('user-a','analysis','same',payload,NOW,db.client)).rejects.toMatchObject({httpStatusCode:409});
  await settleMonthlyUsage(r,'consumed',NOW,db.client);await settleMonthlyUsage(r,'consumed',NOW,db.client);
  await expect(reserveMonthlyUsage('user-a','analysis','same','article-a',NOW,db.client)).rejects.toMatchObject({httpStatusCode:409});
  expect(db.rows.get('user-a').usageStats.articlesAnalyzed).toBe(1);
 });
 it('scopes the same request key to the owning user',async()=>{
  const db=database({'user-a':user(),'user-b':{...user(),id:'user-b'}});
  await reserveMonthlyUsage('user-a','analysis','shared','same',NOW,db.client);await reserveMonthlyUsage('user-b','analysis','shared','same',NOW,db.client);
  expect(db.rows.get('user-a').usageStats.articlesAnalyzed).toBe(1);expect(db.rows.get('user-b').usageStats.articlesAnalyzed).toBe(1);
 });
 it('releases a known no-provider failure idempotently but never refunds a committed result',async()=>{
  const db=database({'user-a':user()});const r=await reserveMonthlyUsage('user-a','analysis','one','article',NOW,db.client);
  await settleMonthlyUsage(r,'not-started',NOW,db.client);await settleMonthlyUsage(r,'not-started',NOW,db.client);
  expect(db.rows.get('user-a').usageStats.articlesAnalyzed).toBe(0);
  const success=await reserveMonthlyUsage('user-a','analysis','two','article',NOW,db.client);await settleMonthlyUsage(success,'consumed',NOW,db.client);await settleMonthlyUsage(success,'not-started',NOW,db.client);
  expect(db.rows.get('user-a').usageStats.articlesAnalyzed).toBe(1);
 });
 it('keeps an unresolved reservation across new reads and reports it as a subset of used quota',async()=>{
  const db=database({'user-a':user()});await reserveMonthlyUsage('user-a','analysis','uncertain','article',NOW,db.client);
  const report=await personalMonthlyUsage('user-a',NOW,db.client);
  expect(report.quota.analysis).toEqual({limit:500,used:1,pending:1,remaining:499});expect(report.session).toBeNull();expect(report.tokens).toBeNull();expect(report.cost).toBeNull();
  expect(JSON.stringify(report)).not.toContain('reservations');
 });
 it('rolls over monthly in UTC while preserving unrelated JSON and never refunds the new period',async()=>{
  const db=database({'user-a':user({articlesAnalyzed:12,chatMessages:3,other:{keep:true}})});const old=await reserveMonthlyUsage('user-a','analysis','old','article',NOW,db.client);
  await reserveMonthlyUsage('user-a','analysis','new','article',new Date('2026-12-01T00:00:00Z'),db.client);
  await settleMonthlyUsage(old,'not-started',new Date('2026-12-01T00:00:01Z'),db.client);
  expect(db.rows.get('user-a').usageStats).toMatchObject({articlesAnalyzed:1,chatMessages:0,other:{keep:true},_quota:{period:'2026-12'}});
 });
 it('a repeated monthly reset does not erase current reservations or spend',async()=>{
  const db=database({'user-a':user()});await reserveMonthlyUsage('user-a','analysis','one','article',NOW,db.client);
  expect(await rolloverMonthlyUsage('user-a',NOW,db.client)).toBe(false);expect(db.rows.get('user-a').usageStats.articlesAnalyzed).toBe(1);
 });
 it('preserves increments from different resources in the same locked JSON row',async()=>{
  const db=database({'user-a':user()});await Promise.all([incrementMonthlyUsage('user-a','searchesPerformed',2,NOW,db.client),reserveMonthlyUsage('user-a','analysis','one','article',NOW,db.client),incrementMonthlyUsage('user-a','chatMessages',1,NOW,db.client)]);
  expect(db.rows.get('user-a').usageStats).toMatchObject({articlesAnalyzed:1,chatMessages:1,searchesPerformed:2});
 });
 it('fails closed for malformed counters and a clock earlier than the recorded period',async()=>{
  for(const stats of [{articlesAnalyzed:'500'},{articlesAnalyzed:-1},{_quota:{period:'2027-01',reservations:{}}}]){
   const db=database({'user-a':user(stats)});await expect(reserveMonthlyUsage('user-a','analysis','one','article',NOW,db.client)).rejects.toMatchObject({httpStatusCode:503});
  }
 });
 it('missing identity and transaction failures never grant an allowance',async()=>{
  const db=database();await expect(reserveMonthlyUsage('missing','analysis','one','article',NOW,db.client)).rejects.toMatchObject({httpStatusCode:401});
  await expect(reserveMonthlyUsage('user-a','analysis','one','article',NOW,{$transaction:async()=>{throw Error('private database message');}} as unknown as PrismaClient)).rejects.toMatchObject({httpStatusCode:503,message:'Usage accounting unavailable'});
 });
 it('public stats parsing preserves counters but strips internal reservation records',async()=>{
  const {safeParseUserUsageStats}=await import('../../../src/infrastructure/http/schemas/user-profile.schema');
  expect(safeParseUserUsageStats({articlesAnalyzed:4,_quota:{period:'2026-11',reservations:{secret:'not public'}}})).toMatchObject({articlesAnalyzed:4});
  expect(JSON.stringify(safeParseUserUsageStats({articlesAnalyzed:4,_quota:{period:'2026-11',reservations:{secret:'not public'}}}))).not.toContain('_quota');
 });
 it('does not let a normal free account acquire chat through accounting alone',async()=>{
  const db=database({'user-a':{...user(),preferences:{entitlements:{deepAnalysis:false}}}});
  await expect(reserveMonthlyUsage('user-a','chat','one','question',NOW,db.client)).rejects.toMatchObject({httpStatusCode:403});
 });
 it('validates identity, request, resource and period before admitting work',async()=>{
  const db=database({'user-a':user()});
  await expect(reserveMonthlyUsage('','analysis','one','payload',NOW,db.client)).rejects.toMatchObject({httpStatusCode:400});
  await expect(reserveMonthlyUsage('user-a','analysis','bad key','payload',NOW,db.client)).rejects.toMatchObject({httpStatusCode:400});
  await expect(reserveMonthlyUsage('user-a','wrong' as never,'one','payload',NOW,db.client)).rejects.toMatchObject({httpStatusCode:400});
  await expect(reserveMonthlyUsage('user-a','analysis','one','payload',new Date(NaN),db.client)).rejects.toMatchObject({httpStatusCode:503});
 });
 it('fails closed for corrupted ledger states instead of erasing reservations',async()=>{
  const key='1'.repeat(64),fingerprint='2'.repeat(64);
  const variants:any[]=[{_quota:'bad'},{_quota:{period:'2026-13',reservations:{}}},{_quota:{period:'2026-11',reservations:[]}},{articlesAnalyzed:0,_quota:{period:'2026-11',reservations:{[key]:{resource:'analysis',fingerprint,state:'reserved'}}}},{articlesAnalyzed:1,_quota:{period:'2026-11',reservations:{bad:{resource:'analysis',fingerprint,state:'reserved'}}}}];
  for(const stats of variants){const db=database({'user-a':user(stats)});await expect(reserveMonthlyUsage('user-a','analysis','one','payload',NOW,db.client)).rejects.toMatchObject({httpStatusCode:503});}
 });
 it('bounds the persisted unresolved/committed ledger and rejects invalid increments',async()=>{
  const entries=Object.fromEntries(Array.from({length:5201},(_,i)=>[i.toString(16).padStart(64,'0'),{resource:'analysis',fingerprint:'2'.repeat(64),state:'reserved'}]));
  const db=database({'user-a':user({articlesAnalyzed:5201,_quota:{period:'2026-11',reservations:entries}})});
  await expect(reserveMonthlyUsage('user-a','chat','one','payload',NOW,db.client)).rejects.toMatchObject({httpStatusCode:503});
  await expect(incrementMonthlyUsage('user-a','searchesPerformed',0,NOW,db.client)).rejects.toMatchObject({httpStatusCode:400});
 });

});

describe('quota corruption and failed-accounting safety', () => {
 it.each([false, 'not-json-object', []])('rejects malformed stored stats %j without rewriting them', async raw => {
  const db = database({'user-a': user(raw)});
  await expect(personalMonthlyUsage('user-a', NOW, db.client)).rejects.toMatchObject({httpStatusCode:503});
  expect(db.rows.get('user-a').usageStats).toEqual(raw);
 });
 it.each([null, undefined])('adopts an absent legacy stats object %j safely', async raw => {
  const db = database({'user-a': {...user(), usageStats:raw}});
  expect((await personalMonthlyUsage('user-a', NOW, db.client)).usageStats).toEqual({articlesAnalyzed:0,chatMessages:0,searchesPerformed:0});
 });
 it.each([null, [], {resource:'other',fingerprint:'2'.repeat(64),state:'reserved'},
  {resource:'analysis',fingerprint:4,state:'reserved'}, {resource:'analysis',fingerprint:'bad',state:'reserved'},
  {resource:'analysis',fingerprint:'2'.repeat(64),state:'released'}])('rejects malformed ledger entry %j without losing pending usage',async entry=>{
  const stats={articlesAnalyzed:1,_quota:{period:'2026-11',reservations:{['1'.repeat(64)]:entry}}};
  const db=database({'user-a':user(stats)});
  await expect(personalMonthlyUsage('user-a',NOW,db.client)).rejects.toMatchObject({httpStatusCode:503});
  expect(db.rows.get('user-a').usageStats).toEqual(stats);
 });
 it('refuses a corrupt subscription instead of granting a default plan',async()=>{
  const db=database({'user-a':user({},'unknown')});
  await expect(reserveMonthlyUsage('user-a','analysis','one','payload',NOW,db.client)).rejects.toMatchObject({httpStatusCode:503});
  expect(db.rows.get('user-a').usageStats).toEqual({});
 });
 it.each([{preferences:null},{preferences:{entitlements:'invalid'}}])('invalid entitlement storage cannot grant free chat %j',async patch=>{
  const db=database({'user-a':{...user(),...patch}});
  await expect(reserveMonthlyUsage('user-a','chat','one','payload',NOW,db.client)).rejects.toMatchObject({httpStatusCode:403});
  expect(db.rows.get('user-a').usageStats).toEqual({});
 });
 it.each([{fingerprint:'3'.repeat(64)},{resource:'chat'}])('rejects mismatched settlement %j without modifying the owned reservation',async patch=>{
  const db=database({'user-a':user()});const r=await reserveMonthlyUsage('user-a','analysis','one','payload',NOW,db.client);
  const before=structuredClone(db.rows.get('user-a').usageStats);
  await expect(settleMonthlyUsage({...r,...patch} as typeof r,'not-started',NOW,db.client)).rejects.toMatchObject({httpStatusCode:503});
  expect(db.rows.get('user-a').usageStats).toEqual(before);
 });
 it('rejects invalid settlement and an overflowing counter without reducing or erasing usage',async()=>{
  const db=database({'user-a':user({searchesPerformed:Number.MAX_SAFE_INTEGER})});
  await expect(incrementMonthlyUsage('user-a','searchesPerformed',1,NOW,db.client)).rejects.toMatchObject({httpStatusCode:503});
  expect(db.rows.get('user-a').usageStats.searchesPerformed).toBe(Number.MAX_SAFE_INTEGER);
  await expect(settleMonthlyUsage({userId:'user-a'} as never,'invalid' as never,NOW,db.client)).rejects.toMatchObject({httpStatusCode:400});
 });
 it('releases a chat reservation without affecting analysis and reports premium limits',async()=>{
  const db=database({'user-a':user({articlesAnalyzed:7},'PREMIUM')});
  const r=await reserveMonthlyUsage('user-a','chat','chat','question',NOW,db.client);
  await settleMonthlyUsage(r,'not-started',NOW,db.client);
  expect((await personalMonthlyUsage('user-a',NOW,db.client)).quota).toEqual({analysis:{limit:5000,used:7,pending:0,remaining:4993},chat:{limit:200,used:0,pending:0,remaining:200}});
 });
 it('uses the current UTC clock and configured client when callers omit optional arguments',async()=>{
  vi.useFakeTimers();vi.setSystemTime(NOW);
  const db=database({'user-a':user()});defaultClient.mockReturnValue(db.client);
  try {
   const r=await reserveMonthlyUsage('user-a','analysis','default','payload');
   await settleMonthlyUsage(r,'consumed');
   await incrementMonthlyUsage('user-a','searchesPerformed');
   expect(await rolloverMonthlyUsage('user-a')).toBe(false);
   expect((await personalMonthlyUsage('user-a')).usageStats).toEqual({articlesAnalyzed:1,chatMessages:0,searchesPerformed:1});
  } finally {vi.useRealTimers();defaultClient.mockReset();}
 });
});

describe('maximum valid monthly ledger',()=>{
 it('rejects both resources at the exact combined premium limit before admitting more work',async()=>{
  const entries=Object.fromEntries(Array.from({length:5200},(_,i)=>[i.toString(16).padStart(64,'0'),{resource:i<5000?'analysis':'chat',fingerprint:'2'.repeat(64),state:'committed'}]));
  const stats={articlesAnalyzed:5000,chatMessages:200,_quota:{period:'2026-11',reservations:entries}};
  const db=database({'user-a':user(stats,'PREMIUM')});
  for(const resource of ['analysis','chat'] as const) {
   await expect(reserveMonthlyUsage('user-a',resource,'overflow','payload',NOW,db.client)).rejects.toMatchObject({httpStatusCode:429,errorCode:'QUOTA_EXCEEDED'});
  }
  expect(db.rows.get('user-a').usageStats).toEqual(stats);
 });
});


describe('administrative grant expiry in monthly accounting',()=>{
 it('applies a temporary plan at reservation time and preserves all previous counters',async()=>{
  const access={'user-a':{plan:'PREMIUM',deep_analysis:null,starts_at:new Date('2026-11-13T11:00:00Z'),expires_at:new Date('2026-11-13T13:00:00Z')}};
  const db=database({'user-a':user({articlesAnalyzed:500,chatMessages:4,cost:0.21,custom:'keep'})},access);
  const reservation=await reserveMonthlyUsage('user-a','analysis','during-grant','article',NOW,db.client);
  expect(reservation.subscriptionPlan).toBe('PREMIUM');
  expect(db.rows.get('user-a').subscriptionPlan).toBe('FREE');
  expect(db.rows.get('user-a').usageStats).toMatchObject({articlesAnalyzed:501,chatMessages:4,cost:0.21,custom:'keep'});
  const after=new Date('2026-11-13T13:00:00Z');
  await expect(reserveMonthlyUsage('user-a','analysis','expired-grant','article',after,db.client)).rejects.toMatchObject({errorCode:'QUOTA_EXCEEDED'});
  expect(db.rows.get('user-a').usageStats.articlesAnalyzed).toBe(501);
  expect((await personalMonthlyUsage('user-a',after,db.client)).quota.analysis).toMatchObject({limit:500,used:501,remaining:0});
 });
 it('a scheduled feature grant only enables chat in its precise interval',async()=>{
  const access={'user-a':{plan:null,deep_analysis:true,starts_at:new Date('2026-11-13T12:00:00Z'),expires_at:new Date('2026-11-13T13:00:00Z')}};
  const db=database({'user-a':{...user(),preferences:{entitlements:{deepAnalysis:false}}}},access);
  await expect(reserveMonthlyUsage('user-a','chat','before-grant','question',new Date('2026-11-13T11:59:59Z'),db.client)).rejects.toMatchObject({httpStatusCode:403});
  await reserveMonthlyUsage('user-a','chat','during-grant','question',NOW,db.client);
  await expect(reserveMonthlyUsage('user-a','chat','after-grant','question',new Date('2026-11-13T13:00:00Z'),db.client)).rejects.toMatchObject({httpStatusCode:403});
  expect(db.rows.get('user-a').usageStats.chatMessages).toBe(1);
 });
});
