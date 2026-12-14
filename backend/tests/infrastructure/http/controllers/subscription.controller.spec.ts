import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import type { Request, Response } from 'express';
const db = vi.hoisted(() => ({ update: vi.fn(), query: vi.fn(), transaction: vi.fn(), outsideUpdate: vi.fn() }));
vi.mock('../../../../src/infrastructure/persistence/prisma.client', () => ({ getPrismaClient: () => ({ $transaction: db.transaction, user:{update:db.outsideUpdate} }) }));
import { SubscriptionController } from '../../../../src/infrastructure/http/controllers/subscription.controller';
const NOW = new Date('2026-12-14T12:00:00.000Z');
let profile: { id:string;subscriptionPlan:'FREE'|'PREMIUM';preferences:unknown;usageStats:unknown }, override: unknown[];
const tx = { user:{update:db.update},$queryRaw:db.query };
function response(){const json=vi.fn(),status=vi.fn().mockReturnThis();const res={status,json};status.mockImplementation(()=>res);return{res:res as unknown as Response,status,json};}
function req(code?:string){return {user:{uid:'user-123'},body:code===undefined?{}:{code}} as Request;}
beforeEach(()=>{
 vi.clearAllMocks();vi.useFakeTimers({toFake:['Date']});vi.setSystemTime(NOW);vi.stubEnv('PROMO_CODES','VERITY_ADMIN,MASTER_AI_2026');
 profile={id:'user-123',subscriptionPlan:'FREE',preferences:{theme:'dark',categories:['ciencia'],entitlements:{deepAnalysis:false}},usageStats:{articlesAnalyzed:17,cost:0.03,_quota:{preserved:true}}};override=[];
 db.transaction.mockImplementation(action=>action(tx));
 db.query.mockImplementation(query=>Promise.resolve((query.strings||query).join('').includes('FROM "users"')?[structuredClone(profile)]:override));
 db.update.mockImplementation(async({data})=>{Object.assign(profile,data);return structuredClone(profile);});
});
afterEach(()=>{vi.unstubAllEnvs();vi.useRealTimers();});
describe('SubscriptionController self-service base plan',()=>{
 it('rejects unauthenticated redemption and cancellation before DB access',async()=>{for(const method of ['redeemCode','cancelSubscription'] as const){const r=response();await new SubscriptionController()[method]({body:{code:'VERITY_ADMIN'}} as Request,r.res);expect(r.status).toHaveBeenCalledWith(401);}expect(db.transaction).not.toHaveBeenCalled();});
 it('rejects invalid promo code without a transaction',async()=>{const r=response();await new SubscriptionController().redeemCode(req('INVALID_CODE'),r.res);expect(r.status).toHaveBeenCalledWith(400);expect(r.json).toHaveBeenCalledWith({error:'Invalid code'});expect(db.transaction).not.toHaveBeenCalled();});
 it('redeems a valid code into base PREMIUM only within the locked transaction',async()=>{const before=structuredClone(profile),r=response();await new SubscriptionController().redeemCode(req('VERITY_ADMIN'),r.res);expect(db.update).toHaveBeenCalledWith({where:{id:'user-123'},data:{subscriptionPlan:'PREMIUM'}});expect(db.outsideUpdate).not.toHaveBeenCalled();expect(r.status).toHaveBeenCalledWith(200);expect(r.json).toHaveBeenCalledWith({success:true,plan:'PREMIUM'});expect(profile.preferences).toEqual(before.preferences);expect(profile.usageStats).toEqual(before.usageStats);});
 it('cancels the base plan without resetting preferences or monthly consumption',async()=>{profile.subscriptionPlan='PREMIUM';const before=structuredClone(profile),r=response();await new SubscriptionController().cancelSubscription(req(),r.res);expect(db.update).toHaveBeenCalledWith({where:{id:'user-123'},data:{subscriptionPlan:'FREE'}});expect(r.json).toHaveBeenCalledWith({success:true,plan:'FREE'});expect(profile.preferences).toEqual(before.preferences);expect(profile.usageStats).toEqual(before.usageStats);});
 it('returns the active administrative grant after base cancellation without changing it',async()=>{profile.subscriptionPlan='PREMIUM';override=[{plan:'PREMIUM',deep_analysis:null,starts_at:new Date(NOW.getTime()-1000),expires_at:new Date(NOW.getTime()+1000)}];const saved=structuredClone(override),r=response();await new SubscriptionController().cancelSubscription(req(),r.res);expect(profile.subscriptionPlan).toBe('FREE');expect(r.json).toHaveBeenCalledWith({success:true,plan:'PREMIUM'});expect(override).toEqual(saved);});
 it('returns base FREE at the grant expiry boundary without deleting the grant',async()=>{override=[{plan:'PREMIUM',deep_analysis:true,starts_at:new Date(NOW.getTime()-2000),expires_at:NOW}];const saved=structuredClone(override),r=response();await new SubscriptionController().cancelSubscription(req(),r.res);expect(r.json).toHaveBeenCalledWith({success:true,plan:'FREE'});expect(override).toEqual(saved);});
 it('respects an active FREE restriction even when a valid code changes the base to PREMIUM',async()=>{override=[{plan:'FREE',deep_analysis:false,starts_at:new Date(NOW.getTime()-1000),expires_at:null}];const r=response();await new SubscriptionController().redeemCode(req('MASTER_AI_2026'),r.res);expect(profile.subscriptionPlan).toBe('PREMIUM');expect(r.json).toHaveBeenCalledWith({success:true,plan:'FREE'});});
 it('does not report success when the locked profile or override cannot be read',async()=>{vi.spyOn(console,'error').mockImplementation(()=>undefined);db.query.mockRejectedValue(new Error('fixture failure'));const r=response();await new SubscriptionController().redeemCode(req('VERITY_ADMIN'),r.res);expect(r.status).toHaveBeenCalledWith(500);expect(db.update).not.toHaveBeenCalled();vi.restoreAllMocks();});
});
