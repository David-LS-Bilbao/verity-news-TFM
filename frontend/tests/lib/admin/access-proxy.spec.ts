// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only',()=>({}));
import { NextRequest } from 'next/server';
import { adminAccessProxy } from '@/lib/server/admin/access-proxy';
const at='2026-12-14T10:00:00.000Z',id='11111111-1111-4111-8111-111111111111',key='22222222-2222-4222-8222-222222222222',version='a'.repeat(64);
const meta={schemaVersion:'verity-admin/v1',observedAt:at,period:{from:null,to:null,timezone:'UTC'},sources:[{key:'verity',state:'available',asOf:at}],partial:false};
const envelope=(data:unknown)=>({success:true,data,meta,privateKey:'NEVER'});
const snapshot=()=>({uid:'reader',version,basePlan:'FREE',baseDeepAnalysis:false,plan:'FREE',deepAnalysis:false,override:null,admin:false,owner:false,capabilities:[],disabled:false,email:'NEVER',rawClaims:'NEVER'});
const operation=(status='COMPLETED')=>({id,actorUid:'operator',targetUid:'reader',action:'access',reason:'Motivo válido de una prueba',status,createdAt:at,completedAt:status==='COMPLETED'?at:null,resultCode:null,before:snapshot(),after:status==='COMPLETED'?snapshot():null,payloadHash:'NEVER'});
const input=()=>({expectedVersion:version,reason:'Motivo válido de una prueba',plan:'PREMIUM',startsAt:at,expiresAt:null});
const authority=()=>({uid:'operator',owner:false,capabilities:['users.plan.write'],reauthenticationRequired:false,mfaRequired:true,writesAvailable:true});
const fetchMock=vi.fn();
function request(resource='access',method='GET',body?:unknown,headers:Record<string,string>={},suffix='') {return new NextRequest('http://localhost/api/internal/admin/'+resource+suffix,{method,headers:{authorization:'Bearer operator-token',...(body===undefined?{}:{'content-type':'application/json','idempotency-key':key}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});}
function reply(body:unknown,status=200){fetchMock.mockImplementation(async(url:string)=>url.endsWith('/session')?Response.json({success:true,data:{uid:'operator',admin:true}}):Response.json(body,{status}));}
beforeEach(()=>{vi.stubGlobal('fetch',fetchMock);fetchMock.mockReset();vi.stubEnv('AI_USAGE_VERITY_API_URL','http://verity.test');});
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
describe('administrative access proxy',()=>{
 it('excludes private text from mutations and masks legacy history',async()=>{
   const marker='Contacto lector@example.invalid';
   reply(envelope({...operation(),reason:marker}));
   const r=await adminAccessProxy(request('access','PATCH',{...input(),reason:marker}),'access','reader');
   expect(r.status).toBe(400);
   expect(r.headers.get('cache-control')).toContain('no-store');
   expect(fetchMock.mock.calls.every(([url])=>url.endsWith('/session'))).toBe(true);
   const detail=await adminAccessProxy(request('operations'),'operations',id);
   expect(detail.status).toBe(200);
   expect((await detail.json()).data.reason).toBe('Motivo oculto por privacidad');
 });
 it('refuses an anonymous request before target, body or backend reads',async()=>{const r=new NextRequest('http://localhost/api/internal/admin/authority');expect((await adminAccessProxy(r,'authority')).status).toBe(401);expect(fetchMock).not.toHaveBeenCalled();});
 it.each([401,403,503])('identity response %s cannot dispatch a write',async status=>{fetchMock.mockResolvedValue(Response.json({private:'NEVER'},{status}));const r=await adminAccessProxy(request('access','PATCH',input()),'access','reader');expect(r.status).toBe(status);expect(fetchMock).toHaveBeenCalledOnce();expect(await r.text()).not.toContain('NEVER');});
 it('returns minimal authority and current target access with no-store',async()=>{for(const [resource,body,target]of [['authority',authority(),undefined],['access',snapshot(),'reader']]as const){reply(envelope(body));const r=await adminAccessProxy(request(resource),'access'===resource?'access':'authority',target);expect(r.status).toBe(200);expect(r.headers.get('cache-control')).toBe('no-store');expect(await r.text()).not.toContain('NEVER');}});
 it('preserves direct backend denials even when its error is a string',async()=>{reply({success:false,error:'Administrator permission required'},403);const r=await adminAccessProxy(request('access','PATCH',input()),'access','reader');expect(r.status).toBe(403);expect((await r.json()).error.code).toBe('CAPABILITY_REQUIRED');});
 it('allows only the fixed origin, verb, sanitized body and idempotency key',async()=>{reply(envelope(operation()));const r=await adminAccessProxy(request('access','PATCH',input(),{origin:'http://localhost'}),'access','reader');expect(r.status).toBe(200);const [url,options]=fetchMock.mock.calls[1];expect(url).toBe('http://verity.test/api/admin/users/reader/access');expect(options).toMatchObject({method:'PATCH',redirect:'error',cache:'no-store',headers:{Authorization:'Bearer operator-token','Idempotency-Key':key,'Content-Type':'application/json'}});expect(JSON.parse(options.body)).toEqual(input());expect(await r.text()).not.toMatch(/NEVER|payloadHash|rawClaims/);expect(fetchMock).toHaveBeenCalledTimes(2);});
 it.each([
  {owner:true},{expectedVersion:'wrong'},{reason:'short'},{plan:['PREMIUM']},{deepAnalysis:'true'},{expiresAt:'2020-01-01T00:00:00.000Z'},
 ])('rejects invalid/unexpected access field before forwarding %#',async patch=>{reply(envelope(operation()));expect((await adminAccessProxy(request('access','PATCH',{...input(),...patch}),'access','reader')).status).toBe(400);expect(fetchMock).toHaveBeenCalledOnce();});
 it('rejects cross-origin writes, duplicate filters, path traversal and wrong verbs',async()=>{reply(envelope(operation()));for(const [r,resource,target,expected]of [[request('access','PATCH',input(),{origin:'https://other.invalid'}),'access','reader',403],[request('access','POST',input()),'access','reader',405],[request('access','GET',undefined,{},'?url=https://other.invalid'),'access','reader',400],[request('access'),'access','..',400],[request('audit','GET',undefined,{},'?limit=2&limit=1'),'audit',undefined,400]]as const){expect((await adminAccessProxy(r,resource,target)).status).toBe(expected);}expect(fetchMock).toHaveBeenCalledTimes(5);});
 it('missing keys and oversized JSON cannot issue a mutation',async()=>{reply(envelope(operation()));const r=request('access','PATCH',input(),{'idempotency-key':'invalid'});expect((await adminAccessProxy(r,'access','reader')).status).toBe(400);const large=request('access','PATCH',{...input(),reason:'x'.repeat(20000)});expect((await adminAccessProxy(large,'access','reader')).status).toBe(400);expect(fetchMock).toHaveBeenCalledTimes(2);});
 it('paginates audit and reads operations without exposing stored payloads',async()=>{reply(envelope({items:[operation()],nextCursor:'opaque_cursor'}));const r=await adminAccessProxy(request('audit','GET',undefined,{},'?limit=1&cursor=older_cursor'),'audit');expect(r.status).toBe(200);expect(fetchMock.mock.calls[1][0]).toBe('http://verity.test/api/admin/audit?limit=1&cursor=older_cursor');expect(await r.text()).not.toMatch(/NEVER|payloadHash/);reply(envelope(operation()));expect((await adminAccessProxy(request('operations'),'operations',id)).status).toBe(200);});
 it.each(['PENDING','PARTIAL','RECONCILIATION_REQUIRED'])('keeps %s as 202 rather than a completed success',async state=>{reply(envelope(operation(state)),202);const r=await adminAccessProxy(request('access','PATCH',input()),'access','reader');expect(r.status).toBe(202);expect((await r.json()).data.status).toBe(state);});
 it('an uncertain dispatch is not retried and warns to reconcile',async()=>{fetchMock.mockImplementation(async(url:string)=>{if(url.endsWith('/session'))return Response.json({success:true,data:{uid:'operator',admin:true}});throw Error('NEVER private provider stack');});const r=await adminAccessProxy(request('access','PATCH',input()),'access','reader');expect(r.status).toBe(503);expect((await r.json()).error.code).toBe('RECONCILIATION_REQUIRED');expect(fetchMock).toHaveBeenCalledTimes(2);});
 it('malformed DTOs and capability arrays cannot become administrative data',async()=>{for(const data of [{...authority(),owner:'true'},{...authority(),capabilities:['unknown']},{...authority(),capabilities:['users.plan.write','users.plan.write']}]){reply(envelope(data));expect((await adminAccessProxy(request('authority'),'authority')).status).toBe(503);}});
});

it('an oversized response after dispatch remains uncertain rather than a field-validation failure',async()=>{
 reply({success:true,data:{},private:'x'.repeat(1_048_577)});
 const r=await adminAccessProxy(request('access','PATCH',input()),'access','reader');
 expect(r.status).toBe(503);expect((await r.json()).error.code).toBe('RECONCILIATION_REQUIRED');expect(fetchMock).toHaveBeenCalledTimes(2);
});
it('a late optimistic conflict preserves its code and auditable operation reference',async()=>{
 reply(envelope({...operation('FAILED'),resultCode:'VERSION_CONFLICT'}),409);
 const response=await adminAccessProxy(request('access','PATCH',input()),'access','reader');
 expect(response.status).toBe(409);expect(await response.json()).toMatchObject({success:false,error:{code:'VERSION_CONFLICT',operationId:id}});
});

it('malformed upstream identity after a dispatched write is uncertainty, not client validation',async()=>{
 reply(envelope({...operation(),targetUid:''}));const r=await adminAccessProxy(request('access','PATCH',input()),'access','reader');
 expect(r.status).toBe(503);expect((await r.json()).error.code).toBe('RECONCILIATION_REQUIRED');
});
it.each(['127.0.0.1:3164', 'localhost:3164', '[::1]:3164'])('accepts a browser same-origin write for actual Host %s despite Next loopback normalization', async host => {
 reply(envelope(operation())); const origin = 'http://' + host;
 const browser = new NextRequest(origin + '/api/internal/admin/users/reader/access', { method: 'PATCH', headers: { authorization: 'Bearer operator-token', host, origin, 'content-type': 'application/json', 'idempotency-key': key }, body: JSON.stringify(input()) });
 const result = await adminAccessProxy(browser, 'access', 'reader');
 expect(result.status).toBe(200); expect(fetchMock).toHaveBeenCalledTimes(2);
});
it.each([
 { host: '127.0.0.1:3164', origin: 'http://localhost:3164' },
 { host: '127.0.0.1:3164', origin: 'http://127.0.0.1:3165' },
 { host: '127.0.0.1:3164', origin: 'https://127.0.0.1:3164' },
 { host: '127.0.0.1:3164', origin: 'https://other.invalid' },
 { host: '127.0.0.1:3164', origin: 'null' },
 { host: '127.0.0.1:3164', origin: 'http://127.0.0.1:3164/' },
 { host: 'other.invalid@127.0.0.1:3164', origin: 'http://127.0.0.1:3164' },
 { host: '127.0.0.1:3164/private', origin: 'http://127.0.0.1:3164' },
 { host: '127.0.0.1:3164,other.invalid', origin: 'http://127.0.0.1:3164' },
 { host: '127.0.0.1:3164' + String.fromCharCode(92) + 'private', origin: 'http://127.0.0.1:3164' },
 { host: '127.0.0.1 :3164', origin: 'http://127.0.0.1:3164' },
])('rejects origin/Host mismatch safely before dispatch: %j', async ({host, origin}) => {
 reply(envelope(operation())); const browser = new NextRequest('http://127.0.0.1:3164/api/internal/admin/users/reader/access', { method: 'PATCH', headers: { authorization: 'Bearer operator-token', host, origin, 'x-forwarded-host': new URL(origin === 'null' ? 'https://other.invalid' : origin).host, 'content-type': 'application/json', 'idempotency-key': key }, body: JSON.stringify(input()) });
 const result = await adminAccessProxy(browser, 'access', 'reader'); expect(result.status).toBe(403);
 expect(await result.json()).toMatchObject({ success: false, error: { code: 'ORIGIN_MISMATCH' } }); expect(fetchMock).toHaveBeenCalledOnce();
});
it('does not trust forwarded host to override the browser destination', async () => {
 reply(envelope(operation())); const browser = new NextRequest('http://127.0.0.1:3164/api/internal/admin/users/reader/access', { method: 'PATCH', headers: { authorization: 'Bearer operator-token', host: '127.0.0.1:3164', origin: 'https://other.invalid', 'x-forwarded-host': 'other.invalid', 'content-type': 'application/json', 'idempotency-key': key }, body: JSON.stringify(input()) });
 const result = await adminAccessProxy(browser, 'access', 'reader'); expect(result.status).toBe(403); expect((await result.json()).error.code).toBe('ORIGIN_MISMATCH'); expect(fetchMock).toHaveBeenCalledOnce();
});
