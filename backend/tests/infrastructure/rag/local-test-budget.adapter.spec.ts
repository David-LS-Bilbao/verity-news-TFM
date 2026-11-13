import { describe, expect, it, vi } from 'vitest';
import { LocalTestBudgetAdapter } from '../../../src/infrastructure/rag/local-test-budget.adapter';
import { AiDisabledError } from '../../../src/domain/errors/infrastructure.error';
const authorization = 'verity-v2-tests-2026-11-13-eur4';
const env = () => ({ VERITY_LOCAL_AI_TEST_BUDGET: authorization, FIREBASE_PROJECT_ID: 'verity-news-staging-768c7', INTEGRATION_DATABASE_DISPOSABLE: '1', VERITY_TEST_DATABASE_URL: 'postgresql://fixture:fixture@127.0.0.1:55432/verity_news_integration_test?schema=public' });
const request = { kind: 'evidence-proposal' as const, requestHash: 'a'.repeat(64), reservationMicrosEUR: 1537 };
function fixture() {
 const dispatch = vi.fn(async (_input, callback: () => Promise<Response>) => callback()), inspect = vi.fn(() => ({ authorizationId: authorization, capMicrosEUR: 4000000 }));
 const load = vi.fn(() => ({ AUTHORIZATION_ID: authorization, CAP_MICROS_EUR: 4000000, openBudget: () => ({ inspect, dispatch }) }));
 return { load, dispatch, inspect };
}
describe('local cumulative budget capability', () => {
 it.each([{ VERITY_LOCAL_AI_TEST_BUDGET: undefined }, { FIREBASE_PROJECT_ID: 'verity-production' }, { INTEGRATION_DATABASE_DISPOSABLE: '0' }, { VERITY_TEST_DATABASE_URL: 'postgresql://fixture:fixture@remote.test:55432/verity_news_integration_test' }, { VERITY_TEST_DATABASE_URL: 'postgresql://fixture:fixture@127.0.0.1:5432/development' }, { VERITY_TEST_DATABASE_URL: 'postgresql://fixture:fixture@127.0.0.1:55432/verity_news_integration_test?sslmode=require' }, { DATABASE_URL: 'postgresql://fixture:fixture@127.0.0.1:5432/development' }])('denies an unsafe environment before loading files or touching keys: %j', changes => {
  const f = fixture(), environment = { ...env(), ...changes }; Object.defineProperty(environment, 'GEMINI_API_KEY', { get: () => { throw new Error('must not inspect credentials'); } });
  expect(() => new LocalTestBudgetAdapter(environment, f.load)).toThrow(AiDisabledError); expect(f.load).not.toHaveBeenCalled();
 });
 it('does not load the canonical ledger at import/construction and persists unique attempt identities before callbacks', async () => {
  const f = fixture(), adapter = new LocalTestBudgetAdapter(env(), f.load), callback = vi.fn(async () => { expect(f.dispatch).toHaveBeenCalled(); return new Response('{}'); });
  expect(f.load).not.toHaveBeenCalled(); await adapter.dispatch(request, callback); await adapter.dispatch(request, callback);
  expect(f.inspect).toHaveBeenCalledTimes(2); const first = f.dispatch.mock.calls[0][0], second = f.dispatch.mock.calls[1][0];
  expect(first).toMatchObject({ reservationMicrosEUR: 1537, requestHash: request.requestHash, planHash: expect.stringMatching(/^[a-f0-9]{64}$/), attemptId: expect.stringMatching(/^evidence-proposal:[a-f0-9-]{36}$/) }); expect(first.attemptId).not.toBe(second.attemptId); expect(callback).toHaveBeenCalledTimes(2);
 });
 it('revalidates revoked permission before any ledger or HTTP effect', async () => {
  const f = fixture(), environment = env(), adapter = new LocalTestBudgetAdapter(environment, f.load), callback = vi.fn(); environment.FIREBASE_PROJECT_ID = 'production'; await expect(adapter.dispatch(request, callback)).rejects.toBeInstanceOf(AiDisabledError); expect(f.load).not.toHaveBeenCalled(); expect(callback).not.toHaveBeenCalled();
 });
 it('does not initialize/reset or dispatch around a missing/corrupted canonical state', async () => {
  const f = fixture(); f.inspect.mockImplementation(() => { throw new Error('Canonical state missing'); }); const callback = vi.fn(); await expect(new LocalTestBudgetAdapter(env(), f.load).dispatch(request, callback)).rejects.toBeInstanceOf(AiDisabledError); expect(callback).not.toHaveBeenCalled(); expect(f.dispatch).not.toHaveBeenCalled();
 });
 it.each([{ ...request, reservationMicrosEUR: 1 }, { ...request, requestHash: 'invalid' }, { ...request, kind: 'other' as never }])('denies changed reservation/protocol before reading canonical state: %j', async input => {
  const f = fixture(), callback = vi.fn(); await expect(new LocalTestBudgetAdapter(env(), f.load).dispatch(input, callback)).rejects.toBeInstanceOf(AiDisabledError); expect(f.load).not.toHaveBeenCalled(); expect(callback).not.toHaveBeenCalled();
 });
 it('keeps the embedding385 reservation and propagates an exhausted ledger without fallback work', async () => {
  const f = fixture(), callback = vi.fn(); f.dispatch.mockRejectedValue(new Error('Budget exhausted'));
  await expect(new LocalTestBudgetAdapter(env(), f.load).dispatch({ ...request, kind: 'embedding-query', reservationMicrosEUR: 385 }, callback)).rejects.toThrow('Budget exhausted'); expect(f.dispatch).toHaveBeenCalledOnce(); expect(callback).not.toHaveBeenCalled();
 });
});

it('persists a full reserve before the callback using the real guard on an isolated test ledger',async()=>{
 const fs=require('node:fs'),path=require('node:path'),os=require('node:os');const module=require('../../../../tools/test-budget/guard.cjs');
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'verity-local-budget-')),stateFile=path.join(directory,'state.json');
 try{const ledger=module.openBudget({stateFile});ledger.initialize();const adapter=new LocalTestBudgetAdapter(env(),()=>({...module,openBudget:()=>ledger}));
  await adapter.dispatch(request,async()=>{expect(ledger.inspect()).toMatchObject({reservedMicrosEUR:1537,attempts:1,statusCounts:{dispatched:1}});return new Response('{}');});
  await expect(adapter.dispatch({...request,kind:'embedding-query',reservationMicrosEUR:385},async()=>{throw new Error('Unknown provider outcome');})).rejects.toThrow('Unknown provider outcome');
  expect(ledger.inspect()).toMatchObject({reservedMicrosEUR:1922,attempts:2,statusCounts:{response_received:1,request_failed:1}});
 }finally{const resolved=path.resolve(directory);if(!resolved.startsWith(path.resolve(os.tmpdir())+path.sep)||!path.basename(resolved).startsWith('verity-local-budget-'))throw new Error('Unsafe test cleanup');fs.rmSync(resolved,{recursive:true,force:true});}
});

it('rejects a substituted authorization or inflated cap before invoking any provider callback',async()=>{
 for(const change of [{AUTHORIZATION_ID:'old-closed-approval'},{CAP_MICROS_EUR:5000000}]){
  const f=fixture(),callback=vi.fn(),load=()=>({...f.load(),...change});await expect(new LocalTestBudgetAdapter(env(),load).dispatch(request,callback)).rejects.toBeInstanceOf(AiDisabledError);expect(callback).not.toHaveBeenCalled();expect(f.dispatch).not.toHaveBeenCalled();
 }
 const f=fixture(),callback=vi.fn();f.inspect.mockReturnValue({authorizationId:authorization,capMicrosEUR:5000000});await expect(new LocalTestBudgetAdapter(env(),f.load).dispatch(request,callback)).rejects.toBeInstanceOf(AiDisabledError);expect(callback).not.toHaveBeenCalled();
});


it.each([undefined,'',' postgresql://fixture@127.0.0.1:55432/verity_news_integration_test'])('rejects absent or padded database URL before loading a budget: %j',url=>{
 const f=fixture();expect(()=>new LocalTestBudgetAdapter({...env(),VERITY_TEST_DATABASE_URL:url},f.load)).toThrow(AiDisabledError);expect(f.load).not.toHaveBeenCalled();
});
it('loads the default canonical guard lazily but uses an injected in-memory capability instead of reading a ledger',async()=>{
 const module=require('../../../../tools/test-budget/guard.cjs'),f=fixture(),callback=vi.fn(async()=>new Response('{}'));
 const open=vi.spyOn(module,'openBudget').mockImplementation(()=>({inspect:f.inspect,dispatch:f.dispatch}));
 try{const adapter=new LocalTestBudgetAdapter(env());expect(open).not.toHaveBeenCalled();await adapter.dispatch(request,callback);expect(open).toHaveBeenCalledOnce();expect(callback).toHaveBeenCalledOnce();}finally{open.mockRestore();}
});
