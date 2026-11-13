import { describe, expect, it, vi } from 'vitest';
import { BudgetedRagGateway, type IRagRequestBudget, type RagBudgetRequest } from '../../../src/infrastructure/rag/budgeted-rag.gateway';
import { EVIDENCE_PROMPTS } from '../../../src/infrastructure/external/gemini-evidence.adapter';
import { PASSAGE_EVIDENCE_PROMPTS } from '../../../src/infrastructure/external/gemini-passage-evidence.adapter';
import { SENTENCE_EVIDENCE_PROMPTS } from '../../../src/infrastructure/external/gemini-sentence-evidence.adapter';
import { RagObservability } from '../../../src/infrastructure/rag/rag-observability';
import { AiDisabledError } from '../../../src/domain/errors/infrastructure.error';
const core = require('../../../../tools/embedding-eval/core.cjs');
const v3 = require('../../../../tools/embedding-eval/evidence-transport-v3.cjs');
const vector = [2, ...Array(767).fill(0)];
const payload = { systemInstruction: EVIDENCE_PROMPTS.proposal, input: { version: 'evidence-answer/v1', question: 'Pregunta ficticia', sources: [] } };
const usage = { promptTokenCount: 10, candidatesTokenCount: 3, totalTokenCount: 13 };
function wire(value: unknown, status = 200, type = 'application/json') { return new Response(JSON.stringify(value), { status, headers: { 'content-type': type } }); }
function generated(u: unknown = usage) { return { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{"decision":"abstain","reason":"insufficient_evidence"}' }] } }], usageMetadata: u }; }
function fixture(value: unknown) {
 const reservations: RagBudgetRequest[] = [];
 const fetchImpl = vi.fn(async (_url: unknown, _options: unknown) => { expect(reservations).toHaveLength(1); return wire(value); });
 const budget: IRagRequestBudget = { dispatch: vi.fn(async (input, request) => { reservations.push(input); return request(); }) };
 return { gateway: new BudgetedRagGateway({ apiKey: 'fixture-key', budget, fetchImpl: fetchImpl as typeof fetch }), fetchImpl, budget, reservations };
}
describe('budgeted RAG HTTP boundary', () => {
 it.each(['document', 'query'] as const)('reserves before HTTP and matches the reviewed embedding001 %s request byte-for-byte', async kind => {
  const f = fixture({ embedding: { values: vector } }), text = kind === 'document' ? 'Titulo\nCuerpo' : 'Consulta';
  const result = await f.gateway.embed(kind, text);
  const expected = core.prepareRequest('gemini-001-768', kind, kind === 'document' ? { title: 'Titulo', text: 'Cuerpo' } : { text });
  const [url, init] = f.fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe(expected.url); expect(init.body).toBe(JSON.stringify(expected.body)); expect(init.redirect).toBe('error');
  expect(result).toEqual([1, ...Array(767).fill(0)]); expect(result.every(n => Number.isFinite(Math.fround(n)))).toBe(true);
  expect(f.reservations[0]).toMatchObject({ kind: 'embedding-' + kind, reservationMicrosEUR: 385, requestHash: core.hash(expected.body) });
 });
 it('normalizes768 finite components to float32 with a unit L2 norm', async () => {
  const f = fixture({ embedding: { values: Array.from({ length: 768 }, (_, i) => i + 1) }, usageMetadata: { promptTokenCount: 12, totalTokenCount: 12 } });
  const result = await f.gateway.embed('query', 'Consulta'); expect(result).toHaveLength(768); expect(Math.hypot(...result)).toBeCloseTo(1, 6); expect(result.every(v => Math.fround(v) === v)).toBe(true);
 });
 it.each(['', 'a'.repeat(1001), 'ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â±'.repeat(501)])('rejects an invalid embedding input before reservation or HTTP', async text => {
  const f = fixture({ embedding: { values: vector } }); await expect(f.gateway.embed('query', text)).rejects.toThrow(); expect(f.budget.dispatch).not.toHaveBeenCalled(); expect(f.fetchImpl).not.toHaveBeenCalled();
 });
 it.each([Array(767).fill(1), Array(768).fill(0), [null, ...Array(767).fill(1)], Array(768).fill(1e308)].map(values => ({ values })))('rejects invalid embedding vectors without a retry', async ({ values }) => {
  const f = fixture({ embedding: { values } }); await expect(f.gateway.embed('query', 'Consulta')).rejects.toThrow(); expect(f.fetchImpl).toHaveBeenCalledOnce(); expect(f.reservations).toHaveLength(1);
 });
 it.each([null, {}, { promptTokenCount: 2049, totalTokenCount: 2049 }, { promptTokenCount: 5, totalTokenCount: 4 }, { promptTokenCount: 5, totalTokenCount: 5, thoughtsTokenCount: 1 }, { promptTokenCount: -1, totalTokenCount: -1 }])('refuses malformed or excessive embedding usage when supplied: %j', async u => {
  const f = fixture({ embedding: { values: vector }, usageMetadata: u }); await expect(f.gateway.embed('query', 'Consulta')).rejects.toThrow(); expect(f.fetchImpl).toHaveBeenCalledOnce();
 });
 it('denies absent budget or key without dispatching any request', async () => {
  const fetchImpl = vi.fn(); const missing = new BudgetedRagGateway({ apiKey: 'fixture-key', fetchImpl });
  await expect(missing.embed('query', 'Consulta')).rejects.toBeInstanceOf(AiDisabledError); await expect(missing.generate('proposal', payload)).rejects.toBeInstanceOf(AiDisabledError); expect(fetchImpl).not.toHaveBeenCalled();
  const budget = { dispatch: vi.fn() }; await expect(new BudgetedRagGateway({ apiKey: '', budget, fetchImpl }).embed('query', 'Consulta')).rejects.toBeInstanceOf(AiDisabledError); expect(budget.dispatch).not.toHaveBeenCalled();
 });
 it('cannot get HTTP past a rejected cumulative reservation', async () => {
  const fetchImpl = vi.fn(), budget = { dispatch: vi.fn().mockRejectedValue(new Error('Budget exhausted')) };
  await expect(new BudgetedRagGateway({ apiKey: 'fixture', budget, fetchImpl }).embed('query', 'Consulta')).rejects.toThrow(); expect(fetchImpl).not.toHaveBeenCalled(); expect(budget.dispatch).toHaveBeenCalledOnce();
 });
 it.each(['proposal', 'verification'] as const)('matches V3 generation request and reserves1537 for %s', async stage => {
  const f = fixture(generated()), input = { ...payload, systemInstruction: EVIDENCE_PROMPTS[stage] };
  expect(await f.gateway.generate(stage, input)).toEqual({ decision: 'abstain', reason: 'insufficient_evidence' });
  const [url, init] = f.fetchImpl.mock.calls[0] as unknown as [string, RequestInit]; expect(url).toContain('/gemini-2.5-flash-lite:generateContent'); expect(init.body).toBe(JSON.stringify(v3.requestBody(stage, input, EVIDENCE_PROMPTS))); expect(init.redirect).toBe('error'); expect(f.reservations[0].reservationMicrosEUR).toBe(1537);
 });
 const counters = [usage, { promptTokenCount: 449, candidatesTokenCount: 36, thoughtsTokenCount: 2, totalTokenCount: 487 }, { promptTokenCount: 8192, candidatesTokenCount: 1022, thoughtsTokenCount: 2, totalTokenCount: 9216 }, undefined, null, {}, { ...usage, thoughtsTokenCount: null }, { ...usage, totalTokenCount: 999 }, { ...usage, cachedContentTokenCount: 1 }, { ...usage, toolUsePromptTokenCount: 1 }, { ...usage, promptTokenCount: 8193 }, { promptTokenCount: 10, candidatesTokenCount: 1024, thoughtsTokenCount: 1, totalTokenCount: 1035 }, { ...usage, candidatesTokenCount: -1 }];
 it.each(counters)('has the same strict usage decision as V3: %j', async u => {
  const f = fixture({ ...generated(), usageMetadata: u }); if (v3.inspectUsage(u).violation === null) await expect(f.gateway.generate('proposal', payload)).resolves.toBeDefined(); else await expect(f.gateway.generate('proposal', payload)).rejects.toThrow(); expect(f.fetchImpl).toHaveBeenCalledOnce(); expect(f.reservations).toHaveLength(1);
 });
 it('reports bounded thinking drift and never lets diagnostics buy another request', async () => {
  const f = fixture(generated({ promptTokenCount: 10, candidatesTokenCount: 3, thoughtsTokenCount: 2, totalTokenCount: 15 })), warning = vi.fn(() => { throw new Error('Observer offline'); });
  const gateway = new BudgetedRagGateway({ apiKey: 'fixture', budget: f.budget, fetchImpl: f.fetchImpl as typeof fetch, onUsageWarning: warning }); await expect(gateway.generate('proposal', payload)).resolves.toBeDefined(); expect(warning).toHaveBeenCalledWith('thinking_budget_zero_drift'); expect(f.fetchImpl).toHaveBeenCalledOnce();
 });
 it.each([null, {}, { ...generated(), candidates: [] }, { ...generated(), promptFeedback: { blockReason: 'SAFETY' } }, { ...generated(), candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: '{}' }] } }] }, { ...generated(), candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{}', thoughtSignature: 'do-not-store' }] } }] }, { ...generated(), candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'broken JSON' }] } }] }])('rejects invalid generation envelope without a retry: %j', async body => {
  await expect(v3.readJson(wire(body))).rejects.toThrow(); const f = fixture(body); await expect(f.gateway.generate('proposal', payload)).rejects.toThrow(); expect(f.fetchImpl).toHaveBeenCalledOnce(); expect(f.reservations).toHaveLength(1);
 });
 it.each([{ status: 302, type: 'application/json', value: {} }, { status: 503, type: 'application/json', value: {} }, { status: 200, type: 'text/plain', value: generated() }, { status: 200, type: 'application/json', value: { padding: 'x'.repeat(65536) } }])('rejects HTTP/protocol bounds without redirect or retry: $status/$type', async ({ status, type, value }) => {
  const fetchImpl = vi.fn(async () => wire(value, status, type)), budget: IRagRequestBudget = { dispatch: async (_input, request) => request() };
  await expect(new BudgetedRagGateway({ apiKey: 'fixture', budget, fetchImpl }).generate('proposal', payload)).rejects.toThrow(); expect(fetchImpl).toHaveBeenCalledOnce();
 });
 it('rejects a changed prompt or oversized generation input before buying work', async () => {
  const f = fixture(generated()); for (const p of [{ ...payload, systemInstruction: 'Changed prompt' }, { ...payload, input: 'x'.repeat(8192) }]) await expect(f.gateway.generate('proposal', p)).rejects.toThrow(); expect(f.budget.dispatch).not.toHaveBeenCalled(); expect(f.fetchImpl).not.toHaveBeenCalled();
 });
 it('bounds timeout and aborts a pending response without retrying', async () => {
  const fetchImpl = vi.fn((_url: unknown, init: RequestInit) => new Promise<Response>((_resolve, reject) => init.signal!.addEventListener('abort', () => reject(new Error('aborted')), { once: true }))), budget: IRagRequestBudget = { dispatch: async (_input, request) => request() };
  await expect(new BudgetedRagGateway({ apiKey: 'fixture', budget, fetchImpl: fetchImpl as typeof fetch, timeoutMs: 5 }).generate('proposal', payload)).rejects.toThrow(); expect(fetchImpl).toHaveBeenCalledOnce();
 });
 it('does not reserve a call already aborted and refuses unbounded timeout configuration', async () => {
  const f = fixture(generated()), controller = new AbortController(); controller.abort(); await expect(f.gateway.generate('proposal', payload, controller.signal)).rejects.toThrow(); expect(f.budget.dispatch).not.toHaveBeenCalled(); for (const timeoutMs of [0, 12001, NaN]) expect(() => new BudgetedRagGateway({ apiKey: 'fixture', timeoutMs })).toThrow();
 });
});

it('permits one callback only per reserved attempt even if an injected budget is faulty', async () => {
 const fetchImpl=vi.fn(async()=>wire({embedding:{values:vector}}));
 const budget:IRagRequestBudget={dispatch:async(_input,request)=>{const response=await request();await request();return response;}};
 await expect(new BudgetedRagGateway({apiKey:'fixture',budget,fetchImpl}).embed('query','Consulta')).rejects.toThrow();expect(fetchImpl).toHaveBeenCalledOnce();
});

it('snapshots the injected capability and key so caller mutation cannot replace the budget after construction',async()=>{
 const requests:RagBudgetRequest[]=[],first:IRagRequestBudget={dispatch:async(input,request)=>{requests.push(input);return request();}},second={dispatch:vi.fn()};
 const fetchImpl=vi.fn(async(_url:unknown,init:RequestInit)=>{expect(requests).toHaveLength(1);expect((init.headers as Record<string,string>)['x-goog-api-key']).toBe('fixture-original');return wire({embedding:{values:vector}});});
 const options={apiKey:'fixture-original',budget:first,fetchImpl:fetchImpl as typeof fetch};const gateway=new BudgetedRagGateway(options);options.budget=second;options.apiKey='fixture-changed';await gateway.embed('query','Consulta');expect(second.dispatch).not.toHaveBeenCalled();expect(fetchImpl).toHaveBeenCalledOnce();
});
it('does not inspect a credential getter when no budget capability was injected',async()=>{
 const fetchImpl=vi.fn(),options={fetchImpl} as unknown as ConstructorParameters<typeof BudgetedRagGateway>[0];Object.defineProperty(options,'apiKey',{get:()=>{throw new Error('Credential must remain unread');}});const gateway=new BudgetedRagGateway(options);await expect(gateway.embed('query','Consulta')).rejects.toBeInstanceOf(AiDisabledError);expect(fetchImpl).not.toHaveBeenCalled();
});


it('rejects an unreserved response from a faulty budget and preserves a denied capability', async () => {
 const fetchImpl=vi.fn();
 const bypass:IRagRequestBudget={dispatch:async()=>wire(generated())};
 await expect(new BudgetedRagGateway({apiKey:'fixture',budget:bypass,fetchImpl}).generate('proposal',payload)).rejects.toThrow();
 const denial=new AiDisabledError('LocalTestBudget');
 const denied:IRagRequestBudget={dispatch:async()=>{throw denial;}};
 await expect(new BudgetedRagGateway({apiKey:'fixture',budget:denied,fetchImpl}).generate('proposal',payload)).rejects.toBe(denial);
 expect(fetchImpl).not.toHaveBeenCalled();
});
it('rejects a missing embedding envelope after one reserved HTTP attempt',async()=>{
 const f=fixture({});await expect(f.gateway.embed('query','Consulta')).rejects.toThrow();expect(f.fetchImpl).toHaveBeenCalledOnce();
});
it.each(['infinite','norm-drift'])('rejects a numerical codec fault (%s) after validating provider components',async fault=>{
 const f=fixture({embedding:{values:vector}}), spy=vi.spyOn(Math,'fround').mockImplementation(()=>fault==='infinite'?Infinity:0);
 try{await expect(f.gateway.embed('query','Consulta')).rejects.toThrow();expect(f.fetchImpl).toHaveBeenCalledOnce();}finally{spy.mockRestore();}
});
it.each(['status','content-type','finally','abort-before-read','abort-after-read'])('handles failed stream cancellation at %s without retries',async phase=>{
 const controller=new AbortController(), cancel=vi.fn(async()=>{throw new Error('Stream cancellation failed');}), releaseLock=vi.fn();
 const read=vi.fn(async()=>{if(phase==='abort-after-read')controller.abort();return {done:true,value:undefined};});
 const response={ok:phase!=='status',headers:{get:()=>{if(phase==='abort-before-read')controller.abort();return phase==='content-type'?'text/plain':'application/json';}},body:{cancel,getReader:()=>({read,cancel,releaseLock})}} as unknown as Response;
 const fetchImpl=vi.fn(async()=>response),budget:IRagRequestBudget={dispatch:async(_input,request)=>request()};
 await expect(new BudgetedRagGateway({apiKey:'fixture',budget,fetchImpl}).generate('proposal',payload,controller.signal)).rejects.toThrow();
 expect(fetchImpl).toHaveBeenCalledOnce();expect(cancel).toHaveBeenCalled();
});


it('passes the fixed passage proposal prompt literally while preserving generation limits and reservation',async()=>{
 const f=fixture(generated()),input={systemInstruction:PASSAGE_EVIDENCE_PROMPTS.proposal,input:{version:PASSAGE_EVIDENCE_PROMPTS.version,question:'Pregunta',sources:[]}};
 await expect(f.gateway.generate('proposal',input)).resolves.toBeDefined();
 const init=f.fetchImpl.mock.calls[0][1] as RequestInit,body=JSON.parse(init.body as string);
 expect(body.systemInstruction.parts[0].text).toBe(PASSAGE_EVIDENCE_PROMPTS.proposal);expect(body.contents[0].parts[0].text).toBe(JSON.stringify(input.input));
 expect(body.generationConfig).toEqual(v3.requestBody('proposal',payload,EVIDENCE_PROMPTS).generationConfig);expect(f.reservations[0]).toMatchObject({kind:'evidence-proposal',reservationMicrosEUR:1537});
});
it('rejects passage prompts in verification and modified passage proposals before reservation',async()=>{
 const f=fixture(generated());
 await expect(f.gateway.generate('verification',{...payload,systemInstruction:PASSAGE_EVIDENCE_PROMPTS.proposal})).rejects.toThrow();
 await expect(f.gateway.generate('proposal',{...payload,systemInstruction:PASSAGE_EVIDENCE_PROMPTS.proposal+' '})).rejects.toThrow();
 expect(f.budget.dispatch).not.toHaveBeenCalled();expect(f.fetchImpl).not.toHaveBeenCalled();
});


it('passes only the fixed sentence proposal literally and registers its static version without changing transport limits',async()=>{
 const f=fixture(generated()),observer={startRun:vi.fn(async()=> 'sentence-run'),completeRun:vi.fn(async()=>{}),failRun:vi.fn(async()=>{})};
 const prompts={registerPromptVersion:vi.fn(async()=>({id:'sentence-prompt',templateHash:'a'.repeat(64)}))};
 const observability=new RagObservability(observer,undefined,prompts),gateway=new BudgetedRagGateway({apiKey:'fixture',budget:f.budget,fetchImpl:f.fetchImpl as typeof fetch,observability});
 const input={systemInstruction:SENTENCE_EVIDENCE_PROMPTS.proposal,input:{version:SENTENCE_EVIDENCE_PROMPTS.version,question:'Pregunta',sources:[]}};
 await expect(gateway.generate('proposal',input)).resolves.toBeDefined();
 const [url,init]=f.fetchImpl.mock.calls[0] as unknown as [string,RequestInit],body=JSON.parse(init.body as string);
 expect(url).toContain('/gemini-2.5-flash-lite:generateContent');expect(body.systemInstruction.parts[0].text).toBe(SENTENCE_EVIDENCE_PROMPTS.proposal);expect(body.contents[0].parts[0].text).toBe(JSON.stringify(input.input));
 expect(body.generationConfig).toEqual(v3.requestBody('proposal',payload,EVIDENCE_PROMPTS).generationConfig);expect(init.redirect).toBe('error');expect(f.reservations[0]).toMatchObject({kind:'evidence-proposal',reservationMicrosEUR:1537});
 expect(prompts.registerPromptVersion).toHaveBeenCalledWith({module:'verity',promptKey:'rag.evidence.proposal',version:SENTENCE_EVIDENCE_PROMPTS.version,template:SENTENCE_EVIDENCE_PROMPTS.proposal,sourceFile:'backend/src/infrastructure/external/gemini-sentence-evidence.adapter.ts'});
 expect(observer.startRun).toHaveBeenCalledWith(expect.objectContaining({promptVersionId:'sentence-prompt',model:'gemini-2.5-flash-lite'}));expect(f.fetchImpl).toHaveBeenCalledOnce();
});
it('rejects sentence prompts in verification and modified sentence proposals before reserving work',async()=>{
 const f=fixture(generated());
 await expect(f.gateway.generate('verification',{...payload,systemInstruction:SENTENCE_EVIDENCE_PROMPTS.proposal})).rejects.toThrow();
 await expect(f.gateway.generate('proposal',{...payload,systemInstruction:SENTENCE_EVIDENCE_PROMPTS.proposal+' '})).rejects.toThrow();
 expect(f.budget.dispatch).not.toHaveBeenCalled();expect(f.fetchImpl).not.toHaveBeenCalled();
});
