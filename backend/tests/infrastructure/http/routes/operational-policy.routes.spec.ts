import { randomUUID } from 'node:crypto';
import { describe, it, expect, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { operationalRoutes } from '../../../../src/infrastructure/http/routes/operational-policy.routes';
import { createRequireAdministrator } from '../../../../src/infrastructure/http/middleware/admin-auth.middleware';
import { QuotaService } from '../../../../src/domain/services/quota.service';

const cmd = {action:'limits',expectedVersion:0,reason:'Comprobar el consumo global',freeAnalysis:150,freeChat:10,premiumAnalysis:900,premiumChat:80};
function fixture(owner=true, fresh=true, current=owner, caps:string[]=[], ready=true) {
  const uid=randomUUID(), claim={admin:true,adminCapabilities:caps};
  const auth=createRequireAdministrator({
    verifyIdToken:async()=>({uid,...claim,owner,auth_time:Math.floor(Date.now()/1000)-(fresh?0:600)}),
    getUser:async()=>({uid,disabled:false,customClaims:{...claim,owner:current}}),
  });
  const view=vi.fn(),submit=vi.fn().mockReturnValue({status:'COMPLETED'});
  const open=vi.fn(()=>({view,submit}));
  const app=express();app.use(express.json(),operationalRoutes(async()=>ready,open,auth));
  const post=(body:object)=>request(app).post('/').set('Authorization','Bearer test').set('Idempotency-Key',randomUUID()).send(body);
  return {app,uid,post,open,submit};
}
describe('operational policy',()=>{
  it('rejects private audit text before opening local storage', async()=>{
    const f=fixture();
    const response=await f.post({...cmd,reason:'Contacto lector@example.invalid'});
    expect(response.status).toBe(400);
    expect(response.text).not.toContain('example.invalid');
    expect(f.open).not.toHaveBeenCalled();
  });
  it('refuses anonymous reads and nonowners, revoked owners and stale authentication before I/O',async()=>{
    for(const f of [fixture(false),fixture(true,true,false),fixture(true,false)]){
      expect((await request(f.app).get('/')).status).toBe(401);
      expect((await f.post(cmd)).status).toBe(403);
      expect((await f.post({action:'pause',reason:cmd.reason,paused:true,expectedVersion:0})).status).toBe(403);
      expect(f.open).not.toHaveBeenCalled();
    }
  });
  it('rejects invented fields, invalid ranges, quotas and paths',async()=>{
    const f=fixture();
    for(const body of [{freeAnalysis:501},{premiumChat:'25'},{action:'purge'},{key:'provider'},{expectedVersion:-1},{daily:2},{reason:'short'}])
      expect((await f.post({...cmd,...body})).status).toBe(400);
    expect(f.open).not.toHaveBeenCalled();
  });
  it('checks coordination and derives the actor from the verified token',async()=>{
    expect((await fixture(true,true,true,[],false).post(cmd)).status).toBe(503);
    const f=fixture();expect((await f.post(cmd)).status).toBe(200);
    expect(f.submit.mock.calls[0][0]).toBe(f.uid);
  });
  it('delegation allows a fixed backup only and never reports immediate success for pending work',async()=>{
    const f=fixture(false,false,false,['operations.backup.request']);
    const backup={action:'backup',reason:cmd.reason,expectedVersion:0};
    f.submit.mockReturnValue({status:'PENDING'});
    expect((await f.post({...backup,path:'any'})).status).toBe(400);
    expect((await f.post(backup)).status).toBe(202);
    expect((await f.post(cmd)).status).toBe(403);
    expect((await f.post({...backup,action:'preview'})).status).toBe(403);
    expect(f.submit).toHaveBeenCalledTimes(1);
  });
  it('re-reads effective limits on each check and never changes counters or grants access',()=>{
    const limits={monthlyAnalysisLimit:3,monthlyChatLimit:2};
    const service=new QuotaService(()=>({FREE:limits,PRO:limits}));
    const user={id:'u',subscriptionPlan:'FREE' as const,usageStats:{articlesAnalyzed:2,chatMessages:2}};
    service.verifyQuota(user,'analysis');
    limits.monthlyAnalysisLimit=2;
    expect(()=>service.verifyQuota(user,'analysis')).toThrow();
    expect(()=>service.verifyQuota(user,'chat')).toThrow();
    expect(()=>service.canAccessChat(user)).toThrow();
    expect(user.usageStats.articlesAnalyzed).toBe(2);
  });
});
