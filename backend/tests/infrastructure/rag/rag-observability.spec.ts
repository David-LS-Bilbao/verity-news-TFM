import { describe, expect, it, vi } from 'vitest';
import { RagObservability } from '../../../src/infrastructure/rag/rag-observability';
import { BudgetedRagGateway, type IRagRequestBudget } from '../../../src/infrastructure/rag/budgeted-rag.gateway';
import { EVIDENCE_PROMPTS } from '../../../src/infrastructure/external/gemini-evidence.adapter';
function fixture() {
 const observer={startRun:vi.fn(async()=> 'run'),completeRun:vi.fn(async()=>{}),failRun:vi.fn(async()=>{})};
 const costs={estimateCostMicrosEur:vi.fn(async()=>({estimatedCostMicrosEur:7n,pricingId:'price',currency:'EUR'}))};
 return {observer,costs,service:new RagObservability(observer,costs)};
}
const usage={promptTokens:10,completionTokens:5,totalTokens:15};
const budget:IRagRequestBudget={dispatch:async(_input,callback)=>callback()};
const payload={systemInstruction:EVIDENCE_PROMPTS.proposal,input:{question:'private question'}};
function generated(text='{}') {return {candidates:[{finishReason:'STOP',content:{parts:[{text}]}}],usageMetadata:{promptTokenCount:10,candidatesTokenCount:3,thoughtsTokenCount:2,totalTokenCount:15}};}
function gateway(f:ReturnType<typeof fixture>,body:unknown) {const fetchImpl=vi.fn(async()=>new Response(JSON.stringify(body),{headers:{'content-type':'application/json'}}));return {fetchImpl,gateway:new BudgetedRagGateway({apiKey:'fixture',budget,fetchImpl,observability:f.service})};}
describe('request-local RAG attribution',()=>{
 it('attributes each phase, preserving validated usage and price without recording payloads',async()=>{
  const f=fixture(),context={userId:'user-a',requestId:'request-a',correlationId:'correlation-a',endpoint:'/api/chat',entityType:'article',entityId:'id-a',metadata:{prompt:'secret'},promptTemplate:'secret'};
  for(const kind of ['embedding-document','embedding-query','evidence-proposal','evidence-verification'] as const){const result={kind};await expect(f.service.withContext(context,()=>f.service.observe(kind,'model',undefined,async report=>{report(usage);return result;}))).resolves.toBe(result);}
  expect(f.observer.startRun.mock.calls.map(([input])=>(input as any).operationKey)).toEqual(['rag.embedding.document','rag.embedding.query','rag.evidence.proposal','rag.evidence.verification']);
  expect(f.observer.startRun.mock.calls[0][0]).toEqual({module:'verity',operationKey:'rag.embedding.document',provider:'google',model:'model',promptVersionId:undefined,requestId:'request-a',correlationId:'correlation-a',userId:'user-a',endpoint:'/api/chat',entityType:'article',entityId:'id-a'});
  expect(f.observer.completeRun).toHaveBeenCalledWith(expect.objectContaining({...usage,estimatedCostMicrosEur:7n,metadataJson:{usageKnown:true}}));
  expect(JSON.stringify(f.observer.startRun.mock.calls)).not.toContain('secret');expect(f.costs.estimateCostMicrosEur).toHaveBeenCalledTimes(4);
 });
 it('isolates overlapping asynchronous requests, snapshots caller mutation, and restores nested scopes',async()=>{
  const f=fixture();let release!:()=>void;const wait=new Promise<void>(resolve=>{release=resolve;});const context={requestId:'one',userId:'first'};
  const first=f.service.withContext(context,async()=>{await wait;return f.service.observe('evidence-proposal','model',undefined,async()=>1);});context.userId='mutated';
  await f.service.withContext({requestId:'two',userId:'second'},()=>f.service.observe('evidence-verification','model',undefined,async()=>2));release();await first;
  await f.service.withContext({requestId:'outer'},async()=>{await f.service.withContext({requestId:'inner'},()=>f.service.observe('embedding-query','model',undefined,async()=>0));await f.service.observe('embedding-query','model',undefined,async()=>0);});
  expect(f.observer.startRun.mock.calls.map(([input])=>[(input as any).requestId,(input as any).userId])).toEqual([['two','second'],['one','first'],['inner',undefined],['outer',undefined]]);
 });
 it('uses an explicit embedding identity without copying arbitrary context or overriding operation names',async()=>{
  const f=fixture();await f.service.withContext({requestId:'outer',userId:'outer-user'},()=>f.service.observe('embedding-query','model',{requestId:'explicit',userId:'explicit-user',operationKey:'forged',endpoint:'bad\nendpoint',metadata:{secret:'private'}},async()=>0));
  expect(f.observer.startRun).toHaveBeenCalledWith(expect.objectContaining({requestId:'explicit',correlationId:'explicit',userId:'explicit-user',operationKey:'rag.embedding.query',endpoint:undefined}));
 });
 it('generates independent identifiers for calls without a scope and leaves unknown usage/cost null',async()=>{
  const f=fixture();for(let i=0;i<2;i++)await f.service.observe('embedding-query','model',undefined,async()=>0);
  const a=f.observer.startRun.mock.calls[0][0] as any,b=f.observer.startRun.mock.calls[1][0] as any;expect(a.requestId).not.toBe(b.requestId);expect(a.correlationId).toBe(a.requestId);
  expect(f.observer.completeRun).toHaveBeenCalledWith(expect.objectContaining({promptTokens:null,completionTokens:null,totalTokens:null,estimatedCostMicrosEur:null,metadataJson:{usageKnown:false}}));expect(f.costs.estimateCostMicrosEur).not.toHaveBeenCalled();
 });
 it.each(['start','complete','fail','price'])('telemetry failure at %s never changes provider results/errors or buys a retry',async phase=>{
  const f=fixture(),failure=new Error('sensitive provider text'),work=vi.fn(async report=>{report(usage);if(phase==='fail')throw failure;return 'result';});
  if(phase==='start')f.observer.startRun.mockRejectedValue(new Error('observer down'));
  if(phase==='complete')f.observer.completeRun.mockRejectedValue(new Error('observer down'));
  if(phase==='fail')f.observer.failRun.mockRejectedValue(new Error('observer down'));
  if(phase==='price')f.costs.estimateCostMicrosEur.mockRejectedValue(new Error('price down'));
  const result=f.service.observe('evidence-proposal','model',undefined,work);if(phase==='fail')await expect(result).rejects.toBe(failure);else await expect(result).resolves.toBe('result');expect(work).toHaveBeenCalledOnce();
  if(phase==='start'){expect(f.observer.completeRun).not.toHaveBeenCalled();expect(f.costs.estimateCostMicrosEur).not.toHaveBeenCalled();}
  if(phase==='price')expect(f.observer.completeRun).toHaveBeenCalledWith(expect.objectContaining({...usage,estimatedCostMicrosEur:null}));
  if(phase==='fail')expect(f.observer.failRun).toHaveBeenCalledWith(expect.objectContaining({errorCode:'RAG_REQUEST_FAILED',errorMessage:'RAG request failed'}));
 });
 it('does not invent a cost without a pricing port and rejects malformed usage reports',async()=>{
  const f=fixture(),service=new RagObservability(f.observer);await service.observe('embedding-query','model',undefined,async report=>{report({...usage,totalTokens:999});return 0;});expect(f.observer.completeRun).toHaveBeenLastCalledWith(expect.objectContaining({totalTokens:null,estimatedCostMicrosEur:null}));
  await service.observe('embedding-query','model',undefined,async report=>{report(usage);return 0;});expect(f.observer.completeRun).toHaveBeenLastCalledWith(expect.objectContaining({...usage,estimatedCostMicrosEur:null}));
 });
 it('captures paid known generation usage before rejecting malformed output and never logs the output',async()=>{
  const f=fixture(),g=gateway(f,generated('sensitive malformed output'));
  await expect(f.service.withContext({requestId:'paid',userId:'user'},()=>g.gateway.generate('proposal',payload))).rejects.toThrow();
  expect(g.fetchImpl).toHaveBeenCalledOnce();expect(f.observer.failRun).toHaveBeenCalledWith(expect.objectContaining({...usage,estimatedCostMicrosEur:7n}));expect(JSON.stringify(f.observer.failRun.mock.calls,(_k,v)=>typeof v==='bigint'?String(v):v)).not.toContain('sensitive');
 });
 it('keeps absent or invalid usage unknown while retaining a single provider attempt',async()=>{
  for(const body of [{embedding:{values:[1,...Array(767).fill(0)]}},{...generated(),usageMetadata:{promptTokenCount:99999,totalTokenCount:99999}}]){const f=fixture(),g=gateway(f,body);
   if('embedding' in body)await expect(g.gateway.embed('query','private text',{requestId:'embed',userId:'actor'})).resolves.toHaveLength(768);else await expect(g.gateway.generate('proposal',payload)).rejects.toThrow();
   expect(g.fetchImpl).toHaveBeenCalledOnce();expect(f.costs.estimateCostMicrosEur).not.toHaveBeenCalled();expect([...f.observer.completeRun.mock.calls,...f.observer.failRun.mock.calls][0][0]).toMatchObject({totalTokens:null,estimatedCostMicrosEur:null});
  }
 });
});


it('retains known paid embedding counters even when the vector fails validation',async()=>{
 const f=fixture(),g=gateway(f,{embedding:{values:Array(768).fill(0)},usageMetadata:{promptTokenCount:12,totalTokenCount:12}});
 await expect(g.gateway.embed('query','private input',{requestId:'embedding-request',userId:'embedding-user'})).rejects.toThrow();
 expect(g.fetchImpl).toHaveBeenCalledOnce();expect(f.observer.startRun).toHaveBeenCalledWith(expect.objectContaining({requestId:'embedding-request',userId:'embedding-user',model:'gemini-embedding-001'}));
 expect(f.observer.failRun).toHaveBeenCalledWith(expect.objectContaining({promptTokens:12,completionTokens:0,totalTokens:12,estimatedCostMicrosEur:7n}));
});
it('preserves missing pricing as null without changing known usage or repeating work',async()=>{
 const f=fixture();f.costs.estimateCostMicrosEur.mockResolvedValue({estimatedCostMicrosEur:null,pricingId:null,currency:null} as any);
 const work=vi.fn(async(report:(value:typeof usage)=>void)=>{report(usage);return 'answer';});
 await expect(f.service.observe('evidence-verification','gemini-2.5-flash-lite',undefined,work)).resolves.toBe('answer');
 expect(work).toHaveBeenCalledOnce();expect(f.observer.completeRun).toHaveBeenCalledWith(expect.objectContaining({...usage,estimatedCostMicrosEur:null}));
});


it.each(['success','failure'])('registers only static prompt descriptors with best-effort registry %s',async mode=>{
 const f=fixture(),prompts={registerPromptVersion:vi.fn(async()=>{if(mode==='failure')throw new Error('Registry unavailable');return{id:'prompt-id',templateHash:'a'.repeat(64)};})};
 const service=new RagObservability(f.observer,f.costs,prompts),work=vi.fn(async()=> 'answer'),descriptor={version:'protocol/v1',template:'static system instructions',sourceFile:'static.ts'};
 await expect(service.observe('evidence-proposal','model',undefined,work,descriptor)).resolves.toBe('answer');
 expect(prompts.registerPromptVersion).toHaveBeenCalledWith({module:'verity',promptKey:'rag.evidence.proposal',...descriptor});expect(f.observer.startRun).toHaveBeenCalledWith(expect.objectContaining({promptVersionId:mode==='success'?'prompt-id':undefined}));expect(work).toHaveBeenCalledOnce();
 expect(JSON.stringify(f.observer.startRun.mock.calls)).not.toContain('static system instructions');
});
it('does not register prompts for embeddings and uses each reviewed generation version',async()=>{
 const f=fixture(),prompts={registerPromptVersion:vi.fn(async()=>({id:'prompt-id',templateHash:'a'.repeat(64)}))},service=new RagObservability(f.observer,f.costs,prompts);
 await service.observe('embedding-query','gemini-embedding-001',undefined,async()=>0);expect(prompts.registerPromptVersion).not.toHaveBeenCalled();
 const fetchImpl=vi.fn(async()=>new Response(JSON.stringify(generated()),{headers:{'content-type':'application/json'}})),g=new BudgetedRagGateway({apiKey:'fixture',budget,fetchImpl,observability:service});
 const {PASSAGE_EVIDENCE_PROMPTS}=await import('../../../src/infrastructure/external/gemini-passage-evidence.adapter');
 await g.generate('proposal',payload);await g.generate('proposal',{...payload,systemInstruction:PASSAGE_EVIDENCE_PROMPTS.proposal});await g.generate('verification',{...payload,systemInstruction:EVIDENCE_PROMPTS.verification});
 expect(prompts.registerPromptVersion.mock.calls.map(([input])=>[(input as any).version,(input as any).template])).toEqual([[EVIDENCE_PROMPTS.version,EVIDENCE_PROMPTS.proposal],[PASSAGE_EVIDENCE_PROMPTS.version,PASSAGE_EVIDENCE_PROMPTS.proposal],[EVIDENCE_PROMPTS.version,EVIDENCE_PROMPTS.verification]]);
});
