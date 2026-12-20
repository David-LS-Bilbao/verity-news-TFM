// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { feedProxy } from '@/lib/server/admin/feed-proxy';
vi.mock('server-only', () => ({}));

const uuid = '11111111-1111-4111-8111-111111111111';
const at = '2026-12-14T10:00:00.000Z';
const meta = {schemaVersion:'verity-admin/v1', generatedAt:at, partial:false};
const input = {action:'sync', id:'abc', expectedVersion:'0', reason:'Actualizar la portada'};
const origin = 'http://127.0.0.1:3164';
const fetcher = vi.fn();
const wrapped = (data: unknown) => ({success:true, meta, data, debug:'PRIVATE'});
function request(body?: unknown, overrides: Record<string,string> = {}) {
  const headers = {authorization:'Bearer operator', host:'127.0.0.1:3164', origin, 'content-type':'application/json',
    'idempotency-key':uuid, 'x-admin-secret':'PRIVATE', ...overrides};
  return new NextRequest(origin+'/api/internal/admin/feed-management/verity',
    {method:body === undefined ? 'GET' : 'POST', headers, body: JSON.stringify(body)});
}
function reply(value: unknown, status=200) {
  fetcher.mockImplementation(async (url: string) => url.endsWith('/session')
    ? Response.json({success:true,data:{uid:'operator',admin:true}}) : Response.json(value,{status}));
}
beforeEach(() => {
  fetcher.mockReset();
  vi.stubGlobal('fetch',fetcher);
  vi.stubEnv('AI_USAGE_VERITY_API_URL','http://verity.test');
  vi.stubEnv('AI_USAGE_MBA_API_URL','http://mba.test/api');
});
afterEach(() => {vi.unstubAllEnvs();vi.unstubAllGlobals();});

describe('feed proxy', () => {
  it.each(['mba','verity'] as const)('rejects private text before forwarding to %s', async domain=>{
    reply({});
    const response=await feedProxy(request({...input,reason:'Contacto lector@example.invalid'}),domain);
    expect(response.status).toBe(400);
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect(fetcher.mock.calls.every(([url])=>url.endsWith('/session'))).toBe(true);
  });
  it.each([401,403,503])('stops at identity failure %s', async status => {
    fetcher.mockResolvedValue(Response.json({private:'PRIVATE'},{status}));
    const response = await feedProxy(request(input),'mba');
    expect(response.status).toBe(status);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(await response.text()).not.toContain('PRIVATE');
  });
  it.each(['mba','verity'])('sends one explicit write to the fixed %s backend with the same key',async domain => {
    const data = {id:uuid,status:'COMPLETED',actorUid:'operator'};
    reply(wrapped({...data,before:'PRIVATE'}));
    const response = await feedProxy(request(input),domain);
    expect(response.status).toBe(200);
    expect(fetcher).toHaveBeenCalledTimes(2);
    const [target, init] = fetcher.mock.calls[1];
    expect(target).toBe('http://'+domain+'.test/api/admin/feed-management');
    expect(init).toMatchObject({method:'POST',redirect:'error',cache:'no-store'});
    expect(init.headers).toEqual({Authorization:'Bearer operator','Content-Type':'application/json','Idempotency-Key':uuid});
    expect(JSON.parse(init.body)).toEqual(input);
    expect((await response.json()).data).toEqual(data);
  });
  it('distinguishes browser origin mismatch from lost privileges', async () => {
    reply({});
    const response = await feedProxy(request(input,{origin:'http://localhost:3164'}),'verity');
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe('ORIGIN_MISMATCH');
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it.each([{actorUid:'other'},{reason:'short'},{action:'classify'},{url:'http://other.test/'},{id:null},{expectedVersion:null}])(
    'rejects untrusted command fields %#',async extra => {
      reply({});
      expect((await feedProxy(request({...input,...extra}),'verity')).status).toBe(400);
      expect(fetcher).toHaveBeenCalledOnce();
    });
  it('disallows destination injection and unkeyed writes',async () => {
    reply({});
    expect((await feedProxy(request(),'../other')).status).toBe(400);
    expect((await feedProxy(request(input,{'idempotency-key':'none'}),'mba')).status).toBe(400);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it.each(['mba','verity'])('reads only whitelisted %s catalogue data, keeping unknown metrics null', async domain => {
    const feed = {id:'abc',name:'Medio',url:'https://public.test/news',active:true,category:'general',version:'0',outletId:uuid};
    reply(wrapped({countries:[],outlets:[],feeds:[{...feed,raw:'PRIVATE'}],categories:['general'],audit:[],
      history:[{id:uuid,feedId:'abc',startedAt:at,finishedAt:null,status:'PENDING',valid:null,created:null,repeated:null,failed:null,error:null,details:'PRIVATE'}]}));
    const response = await feedProxy(request(),domain);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toContain('no-store');
    const json = await response.json();
    expect(json.data.history[0].valid).toBeNull();
    expect(json.meta.sources[0].key).toBe(domain);
    expect(JSON.stringify(json)).not.toContain('PRIVATE');
    expect(fetcher.mock.calls.every(([,init]) => !init.body)).toBe(true);
  });
  it('keeps lost responses uncertain, without retries or upstream details',async () => {
    reply(wrapped({private:'PRIVATE'}));
    const result = await feedProxy(request(input),'mba');
    expect((await result.json()).error.code).toBe('RECONCILIATION_REQUIRED');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it.each([401,403,409,429])('keeps the upstream status %s without forwarding details',async status => {
    reply({error:{code:'VERSION_CONFLICT',stack:'PRIVATE'}},status);
    const result = await feedProxy(request(input),'mba');
    expect(result.status).toBe(status);
    expect(await result.text()).not.toContain('PRIVATE');
  });
});
