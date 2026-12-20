// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { operationsProxy } from '@/lib/server/admin/operations-proxy';
import { limits, policyUrl } from '@/lib/admin/operational-policy';
vi.mock('server-only',()=>({}));
const id='11111111-1111-4111-8111-111111111111';
const origin='http://127.0.0.1:3164',at='2026-12-15T10:00:00.000Z';
const fetcher=vi.fn();
const cmd={reason:'Verificación de copia local',action:'backup',expectedVersion:0};
const job={...cmd,id,actorUid:'actor',version:0,startedAt:at,finishedAt:null,status:'PENDING',before:null,after:null,secret:'PRIVATE'};
function req(input?:unknown,requestOrigin=origin) {
  return new NextRequest(origin+policyUrl,{method:input?'POST':'GET',
    headers:{authorization:'Bearer token',origin:requestOrigin,host:'127.0.0.1:3164','idempotency-key':id,'content-type':'application/json'},
    body:input?JSON.stringify(input):undefined});
}
beforeEach(()=>{
  vi.stubGlobal('fetch',fetcher);vi.stubEnv('AI_USAGE_VERITY_API_URL','http://verity.test');
  fetcher.mockReset().mockImplementation(async(url:string,init:RequestInit)=>{
    if(url.endsWith('/session'))return Response.json({success:true,data:{uid:'actor',admin:true}});
    const policy={...limits,paused:false};
    const data=init.method==='POST'?job:{version:0,history:[job],policy,defaults:policy,changedAt:null,path:'PRIVATE'};
    return Response.json({success:true,data,meta:{schemaVersion:'verity-admin/v1',observedAt:at}},{status:init.method==='POST'?202:200});
  });
});
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
describe('operational proxy',()=>{
  it('rejects private reasons and malformed bodies with a generic non-cacheable response',async()=>{
    const template=req(cmd);
    const bad=new NextRequest(template.url,{method:'POST',headers:template.headers,body:'{PRIVATE_MARKER'});
    for(const input of [bad,req({...cmd,reason:'token: PRIVATE_MARKER'})]){
      const res=await operationsProxy(input);
      expect(res.status).toBe(400);
      expect(res.headers.get('cache-control')).toContain('no-store');
      expect(await res.text()).not.toContain('PRIVATE_MARKER');
    }
    expect(fetcher.mock.calls.every(([url])=>url.endsWith('/session'))).toBe(true);
  });
  it('only forwards a typed command after checking origin',async()=>{
    expect((await operationsProxy(req(cmd,'https://other.invalid'))).status).toBe(403);
    expect((await operationsProxy(req({...cmd,path:'x'}))).status).toBe(400);
    expect((await operationsProxy(req({...cmd,action:'limits',...limits,freeChat:21}))).status).toBe(400);
    expect(fetcher.mock.calls.every(([url])=>url.endsWith('/session'))).toBe(true);
    const res=await operationsProxy(req(cmd));
    expect(res.status).toBe(202);
    expect(await res.text()).not.toContain('PRIVATE');
    expect(fetcher.mock.calls.at(-1)?.[0]).toBe('http://verity.test/api/admin/operational-policy');
  });
  it('projects only public policy fields with no shared cache',async()=>{
    const res=await operationsProxy(req());
    expect(res.headers.get('cache-control')).toContain('no-store');
    expect(res.status).toBe(200);
    expect(await res.text()).not.toContain('PRIVATE');
  });
});
