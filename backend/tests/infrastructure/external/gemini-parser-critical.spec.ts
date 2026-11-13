import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GeminiClient } from '../../../src/infrastructure/external/gemini.client';
import { TokenTaximeter } from '../../../src/infrastructure/monitoring/token-taximeter';
import { ExternalAPIError } from '../../../src/domain/errors/infrastructure.error';

const { generate, warn } = vi.hoisted(() => ({ generate: vi.fn(), warn: vi.fn() }));
vi.mock('../../../src/infrastructure/logger/logger', () => ({ createModuleLogger: () => ({ warn, debug: vi.fn(), info: vi.fn(), error: vi.fn() }) }));
vi.mock('@google/generative-ai', () => ({
 GoogleGenerativeAI: class {
  getGenerativeModel() { return { generateContent: generate, embedContent: vi.fn() }; }
 },
}));
const input={title:'Título ficticio',content:'El informe describe un hecho y sus antecedentes verificables. '.repeat(20),source:'Fuente ficticia',language:'es',analysisMode:'moderate' as const};
const valid={summary:'Un resumen editorial válido del hecho descrito.',factCheck:{claims:['El informe presenta datos'],verdict:'SupportedByArticle',reasoning:'Aparece en el texto'}};
const response=(text:string,usageMetadata:unknown=null)=>({response:{text:()=>text,usageMetadata}});
function setup() {const taximeter=new TokenTaximeter();return {client:new GeminiClient('fixture-key',taximeter),taximeter};}

beforeEach(()=>{generate.mockReset();warn.mockClear();});
afterEach(()=>{vi.useRealTimers();});

describe('Gemini parser and repair through the public analysis API',()=>{
 it('parses fenced JSON once without repair and ignores uncontracted provider fields',async()=>{
  const {client}=setup();generate.mockResolvedValue(response('```json\n'+JSON.stringify({...valid,privateUnexpected:{marker:'fixture-diagnostic'}})+'\n```'));
  const result=await client.analyzeArticle(input);
  expect(result.summary).toBe(valid.summary);expect(result.formatError).toBe(false);expect(generate).toHaveBeenCalledOnce();
  expect(JSON.stringify(result)).not.toContain('fixture-diagnostic');
 });
 it('coerces legacy nested textual fields and bounds arrays and comments without a paid repair',async()=>{
  const {client}=setup();const longComment='Comentario '.repeat(30);
  generate.mockResolvedValue(response(JSON.stringify({summary:{content:'Resumen normalizado desde un objeto.'},biasComment:longComment,reliabilityComment:longComment,
   biasIndicators:[null,'',{indicator:'Lenguaje: "una cita primera"'},{quote:'Lenguaje: "una cita segunda"'},{other:'Lenguaje: "una cita tercera"'}],
   evidence_needed:Array.from({length:7},(_,i)=>({need:'Fuente '+i})),factCheck:{claims:Array.from({length:8},(_,i)=>({claim:'Hecho '+i})),reasoning:{details:'Afirmación interna'},verdict:'Verified'}})));
  const result=await client.analyzeArticle(input);
  expect(result.summary).toBe('Resumen normalizado desde un objeto.');expect(result.biasComment?.length).toBeLessThanOrEqual(220);expect(result.reliabilityComment?.length).toBeLessThanOrEqual(220);
  expect(result.evidence_needed).toHaveLength(4);expect(result.factCheck.claims).toHaveLength(5);expect(result.factCheck.verdict).toBe('SupportedByArticle');expect(result.factCheck.reasoning).toBe('Afirmación interna');expect(generate).toHaveBeenCalledOnce();
 });
 it('normalizes deep section objects and caps their size at the public boundary',async()=>{
  const {client}=setup();generate.mockResolvedValue(response(JSON.stringify({...valid,deep:{sections:{known:Array.from({length:14},(_,i)=>({text:'Conocido '+i})),unknown:[{value:'Sin contraste externo'}],quotes:[{quote:'Una cita literal'}],risks:Array.from({length:8},(_,i)=>({item:'Riesgo '+i}))}}})));
  const result=await client.analyzeArticle({...input,analysisMode:'deep'});
  expect(result.deep?.sections.known).toHaveLength(10);expect(result.deep?.sections.risks).toHaveLength(4);expect(result.deep?.sections.unknown).toEqual(['Sin contraste externo']);expect(result.deep?.sections.quotes).toEqual(['Una cita literal']);expect(generate).toHaveBeenCalledOnce();
 });
 it('uses a bounded source extract when the model omits a summary, with no repair request',async()=>{
  const {client}=setup();generate.mockResolvedValue(response(JSON.stringify({biasIndicators:[],factCheck:{claims:[]}})));
  const result=await client.analyzeArticle(input);
  expect(result.summary.split(/\s+/).length).toBeLessThanOrEqual(90);expect(result.summary).toContain('El informe describe');expect(generate).toHaveBeenCalledOnce();
 });
 it('rejects an empty source before buying analysis or repair',async()=>{
  const {client}=setup();generate.mockResolvedValue(response('{}'));
  await expect(client.analyzeArticle({...input,content:''})).rejects.toBeInstanceOf(ExternalAPIError);expect(generate).not.toHaveBeenCalled();
 });
 it('repairs an invalid schema once and does not keep the discarded provider payload',async()=>{
  const {client}=setup();generate.mockResolvedValueOnce(response(JSON.stringify({...valid,category:42}))).mockResolvedValueOnce(response(JSON.stringify(valid)));
  const result=await client.analyzeArticle(input);
  expect(result.summary).toBe(valid.summary);expect(result.formatError).toBe(false);expect(generate).toHaveBeenCalledTimes(2);
 });
 it.each(['not JSON','{"summary":"unfinished"','{"summary":"bad", "category":42}'])('returns an explicit safe format failure when repair is also invalid: %s',async bad=>{
  const {client}=setup();generate.mockResolvedValueOnce(response(bad)).mockResolvedValueOnce(response('{"summary":"bad", "category":42}'));
  const result=await client.analyzeArticle(input);
  expect(result.formatError).toBe(true);expect(result.summary).toBe('No se pudo procesar el formato del analisis. Reintenta.');expect(result.factCheck.verdict).toBe('InsufficientEvidenceInArticle');expect(result.deep).toBeUndefined();expect(generate).toHaveBeenCalledTimes(2);
 });
 it('does not buy a repair for an empty original response',async()=>{
  const {client}=setup();generate.mockResolvedValue(response('  '));
  const result=await client.analyzeArticle(input);
  expect(result.formatError).toBe(true);expect(generate).toHaveBeenCalledOnce();
 });
 it('bounds the raw repair input to 12000 characters and its output budget to 1200 tokens',async()=>{
  const {client}=setup();const raw='x'.repeat(12000)+'DROP_THIS_FIXTURE_SUFFIX';
  generate.mockResolvedValueOnce(response(raw)).mockResolvedValueOnce(response(JSON.stringify(valid)));
  expect((await client.analyzeArticle(input)).formatError).toBe(false);
  const request=generate.mock.calls[1][0],prompt=request.contents[0].parts[0].text;
  expect(prompt.split('RAW_RESPONSE:\n')[1]).toHaveLength(12000);expect(prompt).not.toContain('DROP_THIS_FIXTURE_SUFFIX');expect(request.generationConfig.maxOutputTokens).toBe(1200);expect(generate).toHaveBeenCalledTimes(2);
 });
 it('returns a format failure after the two permitted transient repair attempts',async()=>{
  vi.useFakeTimers();const {client}=setup();generate.mockResolvedValueOnce(response('invalid original')).mockRejectedValue(Error('503 service unavailable'));
  const pending=client.analyzeArticle(input);await vi.runAllTimersAsync();const result=await pending;
  expect(result.formatError).toBe(true);expect(generate).toHaveBeenCalledTimes(3);
 });
 it('does not retry a permanent repair refusal',async()=>{
  const {client}=setup();generate.mockResolvedValueOnce(response('invalid original')).mockRejectedValue(Error('400 invalid request'));
  const result=await client.analyzeArticle(input);expect(result.formatError).toBe(true);expect(generate).toHaveBeenCalledTimes(2);
 });
 it('does not issue a second repair when the permitted repair returns empty text',async()=>{
  const {client}=setup();generate.mockResolvedValueOnce(response('invalid original')).mockResolvedValueOnce(response('   '));
  const result=await client.analyzeArticle(input);expect(result.formatError).toBe(true);expect(generate).toHaveBeenCalledTimes(2);
 });
});

describe('analysis usage and cost metadata contracts',()=>{
 it('does not inflate cost or usage from provider totals that include cached tokens',async()=>{
  const {client,taximeter}=setup();generate.mockResolvedValue(response(JSON.stringify(valid),{promptTokenCount:10,candidatesTokenCount:3,cachedContentTokenCount:7,totalTokenCount:13}));
  const result=await client.analyzeArticle(input);expect(result.usage).toMatchObject({promptTokens:10,completionTokens:3,totalTokens:13});
  expect(result.usage?.costEstimated).toBe(taximeter.calculateCost(10,3));expect(taximeter.getReport().analysis.tokens).toBe(13);
 });
 it('keeps missing usage explicitly unavailable rather than fabricating a zero-token result',async()=>{
  const {client,taximeter}=setup();generate.mockResolvedValue(response(JSON.stringify(valid)));
  expect((await client.analyzeArticle(input)).usage).toBeUndefined();expect(taximeter.getReport().analysis.count).toBe(0);
 });
 it.each([-1,0.5,Number.NaN,Number.POSITIVE_INFINITY])('rejects invalid provider usage %s before recording a successful cost',async invalid=>{
  const {client,taximeter}=setup();generate.mockResolvedValue(response(JSON.stringify(valid),{promptTokenCount:invalid,candidatesTokenCount:3}));
  await expect(client.analyzeArticle(input)).rejects.toBeInstanceOf(ExternalAPIError);
  expect(taximeter.getReport().analysis.count).toBe(0);expect(generate).toHaveBeenCalledOnce();
 });
});

describe('invalid response accounting cannot trigger more provider work',()=>{
 it.each(['candidatesTokenCount','totalTokenCount'])('validates the optional %s even when primary counts look valid',async field=>{
  const {client,taximeter}=setup();generate.mockResolvedValue(response(JSON.stringify(valid),{promptTokenCount:10,candidatesTokenCount:3,[field]:-1}));
  await expect(client.analyzeArticle(input)).rejects.toMatchObject({statusCode:503});expect(generate).toHaveBeenCalledOnce();expect(taximeter.getReport().analysis.count).toBe(0);
 });
 it('rejects an unsafe combined count before cost calculation',async()=>{
  const {client,taximeter}=setup();generate.mockResolvedValue(response(JSON.stringify(valid),{promptTokenCount:Number.MAX_SAFE_INTEGER,candidatesTokenCount:1}));
  await expect(client.analyzeArticle(input)).rejects.toMatchObject({statusCode:503});expect(generate).toHaveBeenCalledOnce();expect(taximeter.getReport().analysis.count).toBe(0);
 });
 it('rejects invalid repair usage without retrying the repair or the original analysis',async()=>{
  const {client,taximeter}=setup();generate.mockResolvedValueOnce(response('invalid original')).mockResolvedValueOnce(response(JSON.stringify(valid),{promptTokenCount:3,candidatesTokenCount:-1}));
  await expect(client.analyzeArticle(input)).rejects.toMatchObject({statusCode:503});expect(generate).toHaveBeenCalledTimes(2);expect(taximeter.getReport().analysis.count).toBe(0);
 });
 it('persists unknown failed usage without requesting a fabricated zero-cost estimate',async()=>{
  const taximeter=new TokenTaximeter();const observer={startRun:vi.fn().mockResolvedValue('fixture-run'),completeRun:vi.fn(),failRun:vi.fn().mockResolvedValue(undefined)};
  const cost={estimateCostMicrosEur:vi.fn().mockResolvedValue({estimatedCostMicrosEur:0n})};
  const client=new GeminiClient('fixture-key',taximeter,{aiObservabilityService:observer as any,tokenAndCostService:cost as any});
  generate.mockResolvedValue(response(JSON.stringify(valid),{promptTokenCount:-1,candidatesTokenCount:3}));
  await expect(client.analyzeArticle(input)).rejects.toMatchObject({statusCode:503});expect(generate).toHaveBeenCalledOnce();expect(observer.completeRun).not.toHaveBeenCalled();
  expect(observer.failRun).toHaveBeenCalledWith(expect.objectContaining({promptTokens:null,completionTokens:null,totalTokens:null,estimatedCostMicrosEur:null}));expect(cost.estimateCostMicrosEur).not.toHaveBeenCalled();
 });
});

describe('usage validation and diagnostic privacy boundaries',()=>{
 it.each([[],false,'fixture-invalid',{promptTokenCount:null},{promptTokenCount:'10'},{candidatesTokenCount:Number.MAX_SAFE_INTEGER+1}])('rejects malformed SDK metadata %j without any second dispatch',async usage=>{
  const {client,taximeter}=setup();generate.mockResolvedValue(response(JSON.stringify(valid),usage));
  await expect(client.analyzeArticle(input)).rejects.toMatchObject({statusCode:503});expect(generate).toHaveBeenCalledOnce();expect(taximeter.getReport().analysis.count).toBe(0);
 });
 it('preserves documented zero defaults only for omitted optional SDK components',async()=>{
  const {client}=setup();generate.mockResolvedValue(response(JSON.stringify(valid),{promptTokenCount:5}));
  expect((await client.analyzeArticle(input)).usage).toMatchObject({promptTokens:5,completionTokens:0,totalTokens:5});expect(generate).toHaveBeenCalledOnce();
 });
 it('records the separate failed repair with unknown cost while retaining the known original usage',async()=>{
  const taximeter=new TokenTaximeter();let index=0;
  const observer={startRun:vi.fn().mockImplementation(async()=>`fixture-${++index}`),completeRun:vi.fn(),failRun:vi.fn().mockResolvedValue(undefined)};
  const cost={estimateCostMicrosEur:vi.fn().mockResolvedValue({estimatedCostMicrosEur:5n})};
  const client=new GeminiClient('fixture-key',taximeter,{aiObservabilityService:observer as any,tokenAndCostService:cost as any});
  generate.mockResolvedValueOnce(response('not JSON',{promptTokenCount:10,candidatesTokenCount:3})).mockResolvedValueOnce(response(JSON.stringify(valid),{promptTokenCount:-1}));
  await expect(client.analyzeArticle(input)).rejects.toMatchObject({statusCode:503});expect(generate).toHaveBeenCalledTimes(2);
  expect(observer.failRun).toHaveBeenCalledWith(expect.objectContaining({runId:'fixture-2',promptTokens:null,completionTokens:null,totalTokens:null,estimatedCostMicrosEur:null}));
  expect(observer.failRun).toHaveBeenCalledWith(expect.objectContaining({runId:'fixture-1',promptTokens:10,completionTokens:3,totalTokens:13,estimatedCostMicrosEur:5n}));
  expect(cost.estimateCostMicrosEur).toHaveBeenCalledOnce();expect(taximeter.getReport().analysis.tokens).toBe(13);
 });
 it.each(['SENSITIVE_FIXTURE_MARKER','{"summary":"SENSITIVE_FIXTURE_MARKER", broken}'])('logs only failure metadata and never raw model content: %s',async raw=>{
  const {client}=setup();generate.mockResolvedValueOnce(response(raw)).mockResolvedValueOnce(response('invalid repair'));
  expect((await client.analyzeArticle(input)).formatError).toBe(true);
  const logs=JSON.stringify(warn.mock.calls);expect(logs).not.toContain('SENSITIVE_FIXTURE_MARKER');expect(logs).toContain('responseLength');expect(generate).toHaveBeenCalledTimes(2);
 });
});

describe('bounded optional parser structures',()=>{
 it('supplies empty deep sections when the provider omits the optional sections object',async()=>{
  const {client}=setup();generate.mockResolvedValue(response(JSON.stringify({...valid,deep:{}})));
  expect((await client.analyzeArticle({...input,analysisMode:'deep'})).deep?.sections).toEqual({known:[],unknown:[],quotes:[],risks:[]});expect(generate).toHaveBeenCalledOnce();
 });
 it('keeps the legacy omitted prompt-count default without inflating completion usage',async()=>{
  const {client}=setup();generate.mockResolvedValue(response(JSON.stringify(valid),{candidatesTokenCount:3}));
  expect((await client.analyzeArticle(input)).usage).toMatchObject({promptTokens:0,completionTokens:3,totalTokens:3});expect(generate).toHaveBeenCalledOnce();
 });
 it('bounds legacy serialized field recovery and keeps numeric and boolean array entries textual',async()=>{
  const {client}=setup();generate.mockResolvedValue(response(JSON.stringify({summary:{count:1,nested:{text:'x'.repeat(400)}},factCheck:{claims:[1,true,{count:3}],reasoning:'Legacy fields',verdict:'SupportedByArticle'}})));
  const result=await client.analyzeArticle(input);expect(result.summary).toHaveLength(280);expect(result.summary.endsWith('...')).toBe(true);expect(result.factCheck.claims).toEqual(['1','true','{"count":3}']);expect(generate).toHaveBeenCalledOnce();
 });
});

describe('billable usage includes thinking and tools exactly once',()=>{
 it('includes observed hidden thinking tokens in analysis usage, session cost and observability',async()=>{
  const taximeter=new TokenTaximeter();const observer={startRun:vi.fn().mockResolvedValue('billable-fixture'),completeRun:vi.fn(),failRun:vi.fn()};
  const cost={estimateCostMicrosEur:vi.fn().mockResolvedValue({estimatedCostMicrosEur:99n})};
  const client=new GeminiClient('fixture-key',taximeter,{aiObservabilityService:observer as any,tokenAndCostService:cost as any});
  generate.mockResolvedValue(response(JSON.stringify(valid),{promptTokenCount:449,candidatesTokenCount:36,thoughtsTokenCount:2,totalTokenCount:487}));
  const result=await client.analyzeArticle(input);
  expect(result.usage).toMatchObject({promptTokens:449,completionTokens:38,totalTokens:487,costEstimated:taximeter.calculateCost(449,38)});
  expect(taximeter.getReport().analysis).toMatchObject({promptTokens:449,completionTokens:38,tokens:487,cost:taximeter.calculateCost(449,38)});
  expect(observer.completeRun).toHaveBeenCalledWith(expect.objectContaining({promptTokens:449,completionTokens:38,totalTokens:487,estimatedCostMicrosEur:99n}));
  expect(cost.estimateCostMicrosEur).toHaveBeenCalledWith(expect.objectContaining({promptTokens:449,completionTokens:38}));expect(generate).toHaveBeenCalledOnce();
 });
 it.each([true,false])('combines tool input and thinking output without adding cached prompt twice; total present=%s',async includeTotal=>{
  const {client,taximeter}=setup();const usage={promptTokenCount:10,toolUsePromptTokenCount:4,candidatesTokenCount:3,thoughtsTokenCount:2,cachedContentTokenCount:7,...(includeTotal?{totalTokenCount:19}:{})};
  generate.mockResolvedValue(response(JSON.stringify(valid),usage));const result=await client.analyzeArticle(input);
  expect(result.usage).toMatchObject({promptTokens:14,completionTokens:5,totalTokens:19,costEstimated:taximeter.calculateCost(14,5)});expect(taximeter.getReport().analysis.tokens).toBe(19);expect(generate).toHaveBeenCalledOnce();
 });
 it('shares the same billable counts with public RAG chat',async()=>{
  const {client,taximeter}=setup();generate.mockResolvedValue(response('Respuesta ficticia',{promptTokenCount:10,toolUsePromptTokenCount:4,candidatesTokenCount:3,thoughtsTokenCount:2,cachedContentTokenCount:7,totalTokenCount:19}));
  expect(await client.generateChatResponse('Contexto ficticio','Pregunta ficticia')).toBe('Respuesta ficticia');
  expect(taximeter.getReport().ragChat).toMatchObject({promptTokens:14,completionTokens:5,tokens:19,cost:taximeter.calculateCost(14,5)});expect(generate).toHaveBeenCalledOnce();
 });
 it('records thinking and tool costs in the separate repair operation',async()=>{
  const taximeter=new TokenTaximeter();let index=0;const observer={startRun:vi.fn().mockImplementation(async()=>`billable-${++index}`),completeRun:vi.fn(),failRun:vi.fn()};
  const cost={estimateCostMicrosEur:vi.fn().mockResolvedValue({estimatedCostMicrosEur:99n})};const client=new GeminiClient('fixture-key',taximeter,{aiObservabilityService:observer as any,tokenAndCostService:cost as any});
  generate.mockResolvedValueOnce(response('invalid original',{promptTokenCount:10,candidatesTokenCount:3,totalTokenCount:13})).mockResolvedValueOnce(response(JSON.stringify(valid),{promptTokenCount:20,toolUsePromptTokenCount:4,candidatesTokenCount:6,thoughtsTokenCount:2,totalTokenCount:32}));
  expect((await client.analyzeArticle(input)).summary).toBe(valid.summary);
  expect(observer.completeRun).toHaveBeenCalledWith(expect.objectContaining({runId:'billable-2',promptTokens:24,completionTokens:8,totalTokens:32,estimatedCostMicrosEur:99n}));
  expect(cost.estimateCostMicrosEur).toHaveBeenCalledWith(expect.objectContaining({promptTokens:24,completionTokens:8}));expect(generate).toHaveBeenCalledTimes(2);
  expect(taximeter.getReport().analysis).toMatchObject({count:2,promptTokens:34,completionTokens:11,tokens:45,cost:taximeter.calculateCost(10,3)+taximeter.calculateCost(24,8)});
 });
 it.each(['thoughtsTokenCount','toolUsePromptTokenCount','cachedContentTokenCount'].flatMap(field=>[-1,0.5,NaN,Infinity,'2',null].map(value=>({field,value}))))('rejects invalid additional counter $field=$value before recording cost or retrying',async({field,value})=>{
  const {client,taximeter}=setup();generate.mockResolvedValue(response(JSON.stringify(valid),{promptTokenCount:10,candidatesTokenCount:3,[field]:value}));
  await expect(client.analyzeArticle(input)).rejects.toMatchObject({statusCode:503});expect(taximeter.getReport().analysis.count).toBe(0);expect(generate).toHaveBeenCalledOnce();
 });
 it.each([
  {promptTokenCount:Number.MAX_SAFE_INTEGER,toolUsePromptTokenCount:1},
  {promptTokenCount:1,candidatesTokenCount:Number.MAX_SAFE_INTEGER,thoughtsTokenCount:1},
  {promptTokenCount:Number.MAX_SAFE_INTEGER-1,toolUsePromptTokenCount:1,candidatesTokenCount:1},
  {promptTokenCount:10,candidatesTokenCount:3,thoughtsTokenCount:2,totalTokenCount:13},
  {promptTokenCount:10,candidatesTokenCount:3,totalTokenCount:9999},
  {promptTokenCount:10,candidatesTokenCount:3,cachedContentTokenCount:11},
 ])('refuses inconsistent or overflowing billable usage %j without dispatching again',async usage=>{
  const {client,taximeter}=setup();generate.mockResolvedValue(response(JSON.stringify(valid),usage));
  await expect(client.analyzeArticle(input)).rejects.toMatchObject({statusCode:503});expect(taximeter.getReport().analysis.count).toBe(0);expect(generate).toHaveBeenCalledOnce();
 });
 it('does not retry a repair with an invalid hidden-token counter',async()=>{
  const {client}=setup();generate.mockResolvedValueOnce(response('invalid original')).mockResolvedValueOnce(response(JSON.stringify(valid),{promptTokenCount:10,candidatesTokenCount:3,thoughtsTokenCount:-1}));
  await expect(client.analyzeArticle(input)).rejects.toMatchObject({statusCode:503});expect(generate).toHaveBeenCalledTimes(2);
 });
});

describe('repair costs cover known attempts even when the repaired text is unusable',()=>{
 it('records both known provider calls while retaining a safe format failure',async()=>{
  const {client,taximeter}=setup();generate.mockResolvedValueOnce(response('not JSON',{promptTokenCount:10,candidatesTokenCount:3,totalTokenCount:13})).mockResolvedValueOnce(response(' ',{promptTokenCount:20,toolUsePromptTokenCount:4,candidatesTokenCount:6,thoughtsTokenCount:2,totalTokenCount:32}));
  expect((await client.analyzeArticle(input)).formatError).toBe(true);
  expect(taximeter.getReport().analysis).toMatchObject({count:2,promptTokens:34,completionTokens:11,tokens:45,cost:taximeter.calculateCost(10,3)+taximeter.calculateCost(24,8)});expect(generate).toHaveBeenCalledTimes(2);
 });
});
