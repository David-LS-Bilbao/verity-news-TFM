import { describe, expect, it, vi } from 'vitest';
import { AnalyzeArticleUseCase } from '../../src/application/use-cases/analyze-article.usecase';
import { NewsArticle, type ArticleAnalysis } from '../../src/domain/entities/news-article.entity';
import { QuotaService } from '../../src/domain/services/quota.service';

const text = 'El informe describe hechos y ofrece contexto para comprender el debate público. '.repeat(20);
const summary = 'El informe presenta los hechos principales y explica el contexto disponible con detalle.';
const actor = { id: 'reader-fixture', subscriptionPlan: 'FREE' as const, usageStats: { articlesAnalyzed: 0 } };
function article(overrides: Record<string, unknown> = {}) {
 return NewsArticle.reconstitute({ id:'critical-fixture', title:'Información de actualidad', description:'Contexto del informe',
  url:'https://example.invalid/article',urlToImage:'https://example.invalid/image.jpg',publishedAt:new Date('2026-11-13T00:00:00Z'),
  source:'Fixture',author:null,content:text,category:'politica',language:'es',embedding:null,isFavorite:false,
  summary:null,biasScore:null,analysis:null,analyzedAt:null,fetchedAt:new Date(),updatedAt:new Date(),...overrides } as any);
}
function analysis(overrides: Record<string, unknown> = {}): ArticleAnalysis {
 return {summary,biasRaw:0,biasScore:0,biasScoreNormalized:0,biasIndicators:[],clickbaitScore:10,reliabilityScore:60,
  traceabilityScore:50,factualityStatus:'plausible_but_unverified',evidence_needed:[],should_escalate:false,
  sentiment:'neutral',mainTopics:[],factCheck:{claims:['El informe presenta datos'],verdict:'SupportedByArticle',reasoning:'Los datos aparecen en el texto'},
  analysisModeUsed:'standard',...overrides} as ArticleAnalysis;
}
function setup(item = article(), model = analysis()) {
 const repository={findById:vi.fn().mockResolvedValue(item),save:vi.fn().mockImplementation(async x=>x),addFavoriteForUser:vi.fn().mockResolvedValue(undefined),findUnanalyzed:vi.fn().mockResolvedValue([item])};
 const gemini={analyzeArticle:vi.fn().mockResolvedValue(model),generateEmbedding:vi.fn().mockResolvedValue([0.1,0.2])};
 const jina={scrapeUrl:vi.fn()},metadata={extractMetadata:vi.fn(),getBestImageUrl:vi.fn()},vector={upsertItem:vi.fn().mockResolvedValue(undefined)};
 const useCase=new AnalyzeArticleUseCase(repository as any,gemini as any,jina as any,metadata as any,vector as any,new QuotaService());
 return {repository,gemini,jina,metadata,vector,useCase};
}

describe('analysis critical public execution guarantees',()=>{
 it('rejects exhausted quota before reading articles, scraping or invoking either model operation',async()=>{
  const x=setup();await expect(x.useCase.execute({articleId:'critical-fixture',user:{...actor,usageStats:{articlesAnalyzed:500}}})).rejects.toMatchObject({httpStatusCode:429});
  expect(x.repository.findById).not.toHaveBeenCalled();expect(x.jina.scrapeUrl).not.toHaveBeenCalled();expect(x.gemini.analyzeArticle).not.toHaveBeenCalled();expect(x.gemini.generateEmbedding).not.toHaveBeenCalled();
 });
 it('preserves persisted paywall denial even when content and analysis appear reusable',async()=>{
  const x=setup(article({analysisBlocked:true,accessStatus:'PAYWALL',accessReason:null}));
  await expect(x.useCase.execute({articleId:'critical-fixture'})).rejects.toMatchObject({httpStatusCode:422});
  expect(x.gemini.analyzeArticle).not.toHaveBeenCalled();expect(x.repository.save).not.toHaveBeenCalled();
 });
 it.each([Error('favorite storage unavailable'),'unknown failure'])('serves reusable cache despite non-critical favorite failure %s',async failure=>{
  const cached=article().withAnalysis(analysis());const x=setup(cached);x.repository.addFavoriteForUser.mockRejectedValue(failure);
  const result=await x.useCase.execute({articleId:cached.id,user:actor});
  expect(result.summary).toBe(summary);expect(x.repository.addFavoriteForUser).toHaveBeenCalledWith(actor.id,cached.id,true);
  expect(x.gemini.analyzeArticle).not.toHaveBeenCalled();expect(x.gemini.generateEmbedding).not.toHaveBeenCalled();
 });
 it('keeps completed analysis when indexing fails and never retries the paid generation',async()=>{
  const x=setup();x.gemini.generateEmbedding.mockRejectedValue(Error('embedding unavailable'));
  const result=await x.useCase.execute({articleId:'critical-fixture'});
  expect(result.summary).toBe(summary);expect(x.gemini.analyzeArticle).toHaveBeenCalledOnce();expect(x.gemini.generateEmbedding).toHaveBeenCalledOnce();expect(x.vector.upsertItem).not.toHaveBeenCalled();
  expect(x.repository.save.mock.calls.some(([saved])=>saved.isAnalyzed)).toBe(true);
 });
 it('retains successful analysis after an unstructured favorite or vector failure',async()=>{
  const x=setup();x.repository.addFavoriteForUser.mockRejectedValue('unstructured');x.vector.upsertItem.mockRejectedValue(null);
  expect((await x.useCase.execute({articleId:'critical-fixture',user:actor})).summary).toBe(summary);
  expect(x.gemini.analyzeArticle).toHaveBeenCalledOnce();
 });
 it('enriches a missing image after scraping and keeps one model generation',async()=>{
  const x=setup(article({content:null,urlToImage:null}));x.jina.scrapeUrl.mockResolvedValue({content:text,imageUrl:'https://example.invalid/scraped.jpg'});
  await x.useCase.execute({articleId:'critical-fixture'});
  expect(x.repository.save.mock.calls.some(([saved])=>saved.urlToImage==='https://example.invalid/scraped.jpg')).toBe(true);expect(x.metadata.extractMetadata).not.toHaveBeenCalled();expect(x.gemini.analyzeArticle).toHaveBeenCalledOnce();
 });
 it('uses metadata image without letting enrichment change analysis generation',async()=>{
  const x=setup(article({urlToImage:null}));x.metadata.extractMetadata.mockResolvedValue({ogImage:'fixture'});x.metadata.getBestImageUrl.mockReturnValue('https://example.invalid/metadata.jpg');
  await x.useCase.execute({articleId:'critical-fixture'});
  expect(x.repository.save.mock.calls.some(([saved])=>saved.urlToImage==='https://example.invalid/metadata.jpg')).toBe(true);expect(x.gemini.analyzeArticle).toHaveBeenCalledOnce();
 });
 it.each([null,'metadata offline'])('continues safely after metadata extraction rejects %j',async failure=>{
  const x=setup(article({urlToImage:null}));x.metadata.extractMetadata.mockRejectedValue(failure);
  expect((await x.useCase.execute({articleId:'critical-fixture'})).summary).toBe(summary);expect(x.gemini.analyzeArticle).toHaveBeenCalledOnce();
 });
 it('continues with an explicit low-quality fallback when scraping returns unusable content',async()=>{
  const x=setup(article({content:null,description:null}));x.jina.scrapeUrl.mockResolvedValue({content:''});
  const result=await x.useCase.execute({articleId:'critical-fixture'});
  expect(x.gemini.analyzeArticle.mock.calls[0][0]).toMatchObject({analysisMode:'low_cost',inputQuality:'paywall_o_vacio',textSource:'fallback_snippet'});
  expect(result.analysis.factCheck.verdict).toBe('InsufficientEvidenceInArticle');expect(result.analysis.qualityNotice).toBeTruthy();
 });
 it('cleans nested text wrappers and keeps their metadata out of the model prompt',async()=>{
  const content=JSON.stringify({payload:{article:[null,{description:'short',rawText:text}]},flags:{trackingId:'fixture'}});
  const x=setup(article({content}));await x.useCase.execute({articleId:'critical-fixture'});
  const prompt=x.gemini.analyzeArticle.mock.calls[0][0].content;
  expect(prompt).toContain('El informe describe');expect(prompt).not.toContain('trackingId');expect(prompt).not.toContain('rawText');
 });
 it.each(['{ "other":true, "summary":"Texto recuperado sin campos internos." }','{"other":true,"summary":42}','{broken json}'])('normalizes imperfect model summary %s through the public result',async raw=>{
  const x=setup(article(),analysis({summary:raw}));const result=await x.useCase.execute({articleId:'critical-fixture'});
  expect(typeof result.summary).toBe('string');expect(result.summary.length).toBeGreaterThan(0);
  if(raw.includes('Texto recuperado'))expect(result.summary).toBe('Texto recuperado sin campos internos.');
 });
 it('preserves bounded deep output while discarding empty and non-text provider sections',async()=>{
  const known=[null,'',...Array.from({length:15},(_,i)=>'Hecho observado '+i)];
  const x=setup(article(),analysis({deep:{sections:{known,unknown:[],quotes:['"isSubscriberContent"','"trackingId: fixture"','"node_42"','"Una cita relevante para lectores"'],risks:[]}}}));
  const result=await x.useCase.execute({articleId:'critical-fixture',mode:'deep'});
  expect(result.analysis.deep?.sections.known).toHaveLength(10);expect(result.analysis.deep?.sections.unknown.length).toBeGreaterThan(0);expect(result.analysis.deep?.sections.risks.length).toBeGreaterThan(0);
  expect(result.analysis.deep?.sections.quotes.join(' ')).not.toMatch(/isSubscriberContent|trackingId|node_42/);
 });
 it('records a failed batch item for unstructured repository failure and continues without provider work',async()=>{
  const x=setup();x.repository.findById.mockRejectedValue('private failure');
  expect(await x.useCase.executeBatch({limit:1})).toMatchObject({processed:1,successful:0,failed:1,results:[{success:false,error:'Unknown error'}]});
  expect(x.gemini.analyzeArticle).not.toHaveBeenCalled();
 });
});

describe('analysis evidence and access boundaries',()=>{
 it.each(['isSubscriberContent','isSuscriberContent'])('blocks freshly detected %s before any provider work',async flag=>{
  const x=setup(article({content:JSON.stringify({[flag]:true,content:text})}));
  await expect(x.useCase.execute({articleId:'critical-fixture'})).rejects.toMatchObject({httpStatusCode:422});
  expect(x.jina.scrapeUrl).not.toHaveBeenCalled();expect(x.gemini.analyzeArticle).not.toHaveBeenCalled();
  expect(x.repository.save.mock.calls.some(([saved])=>saved.analysisBlocked)).toBe(true);
 });
 it('blocks subscription metadata discovered only after extraction before analysis or embedding',async()=>{
  const x=setup(article({content:null}));x.jina.scrapeUrl.mockResolvedValue({content:text,metadataFlags:{isSubscriberContent:true}});
  await expect(x.useCase.execute({articleId:'critical-fixture'})).rejects.toMatchObject({httpStatusCode:422});
  expect(x.jina.scrapeUrl).toHaveBeenCalledOnce();expect(x.gemini.analyzeArticle).not.toHaveBeenCalled();expect(x.gemini.generateEmbedding).not.toHaveBeenCalled();
 });
 it('keeps analysis when metadata contains no image and unlocks the successful requester',async()=>{
  const x=setup(article({urlToImage:null}));x.metadata.extractMetadata.mockResolvedValue({});x.metadata.getBestImageUrl.mockReturnValue(undefined);
  expect((await x.useCase.execute({articleId:'critical-fixture',user:actor})).summary).toBe(summary);
  expect(x.repository.addFavoriteForUser).toHaveBeenCalledWith(actor.id,'critical-fixture',true);
 });
 it('marks failed extraction of an RSS snippet as insufficient evidence instead of full text',async()=>{
  const x=setup(article({content:null,description:'Un avance informativo. <a href="https://example.invalid/full">Leer más</a>'}));x.jina.scrapeUrl.mockRejectedValue(null);
  const result=await x.useCase.execute({articleId:'critical-fixture'});
  expect(x.gemini.analyzeArticle.mock.calls[0][0]).toMatchObject({textSource:'rss_snippet',inputQuality:'snippet_rss',analysisMode:'low_cost'});
  expect(result.analysis.factCheck.verdict).toBe('InsufficientEvidenceInArticle');
 });
 it('bounds a long editorial summary to five sentences',async()=>{
  const sentences=Array.from({length:8},(_,i)=>'Hecho editorial número '+i+'.');
  const x=setup(article(),analysis({summary:sentences.join(' ')}));
  const result=await x.useCase.execute({articleId:'critical-fixture'});
  expect(result.summary).toBe(sentences.slice(0,5).join(' '));
 });
 it('does not infer extremist ideology from unsupported provider labels',async()=>{
  const indicators=['Encuadre: "un anuncio relevante"','Lenguaje: "una decisión histórica"','Selección: "otra perspectiva diferente"'];
  const x=setup(article(),analysis({biasIndicators:indicators,biasRaw:8,biasScoreNormalized:0.8,articleLeaning:'extremista',traceabilityScore:70}));
  const result=await x.useCase.execute({articleId:'critical-fixture'});
  expect(result.analysis.articleLeaning).toBe('neutral');expect(result.analysis.leaningConfidence).toBe('baja');
 });
 it('limits lengthy cited signals in reader-facing bias commentary',async()=>{
  const indicators=Array.from({length:3},(_,i)=>'Encuadre '+i+': "'+('se presenta evidencia narrativa en detalle '.repeat(2))+'"');
  const x=setup(article(),analysis({biasIndicators:indicators,biasRaw:4,biasScoreNormalized:0.4,articleLeaning:'progresista',traceabilityScore:70}));
  const result=await x.useCase.execute({articleId:'critical-fixture'});
  expect(result.analysis.biasComment?.length).toBeLessThanOrEqual(220);expect(result.analysis.articleLeaning).toBe('progresista');
 });
 it('treats unknown fact-check verdicts as insufficient instead of externally verified',async()=>{
  const x=setup(article(),analysis({factCheck:{claims:['Una afirmación concreta'],verdict:'invalid-provider-verdict',reasoning:'Afirmación presente en el documento'}}));
  expect((await x.useCase.execute({articleId:'critical-fixture'})).analysis.factCheck.verdict).toBe('InsufficientEvidenceInArticle');
 });
 it('keeps a raw JSON array with no extractable article text from leaking wrapper keys into quotations',async()=>{
  const x=setup(article({content:JSON.stringify({data:[null,{irrelevant:true},'tiny'],padding:'x'.repeat(20)})}));
  const result=await x.useCase.execute({articleId:'critical-fixture',mode:'deep'});
  expect(result.analysis.factCheck.verdict).toBe('InsufficientEvidenceInArticle');
  expect(x.gemini.analyzeArticle).toHaveBeenCalledOnce();
 });
});

describe('additional analysis recovery contracts',()=>{
 it('uses the cached analysis summary when its duplicate article field is absent',async()=>{
  const item=article({summary:null,biasScore:0,analysis:JSON.stringify(analysis()),analyzedAt:new Date()});
  const x=setup(item);expect((await x.useCase.execute({articleId:item.id})).summary).toBe(summary);
  expect(x.gemini.analyzeArticle).not.toHaveBeenCalled();
 });
 it('handles an ordinary metadata Error without repeating model work',async()=>{
  const x=setup(article({urlToImage:null}));x.metadata.extractMetadata.mockRejectedValue(Error('metadata unavailable'));
  expect((await x.useCase.execute({articleId:'critical-fixture'})).summary).toBe(summary);
  expect(x.gemini.analyzeArticle).toHaveBeenCalledOnce();
 });
 it('defaults absent model fact-check and factuality to insufficient evidence',async()=>{
  const x=setup(article(),analysis({factCheck:undefined,factualityStatus:undefined,biasRaw:undefined,biasScore:0.2}));
  const result=await x.useCase.execute({articleId:'critical-fixture'});
  expect(result.analysis.factCheck).toMatchObject({claims:[],verdict:'InsufficientEvidenceInArticle'});
  expect(result.analysis.factualityStatus).toBe('no_determinable');expect(result.analysis.biasRaw).toBe(0);
 });
 it('does not assign an unknown model ideology to a reader',async()=>{
  const biasIndicators=['Encuadre: "perspectiva primera"','Selección: "perspectiva segunda"','Lenguaje: "perspectiva tercera"'];
  const x=setup(article(),analysis({biasIndicators,articleLeaning:'unrecognized',traceabilityScore:70}));
  expect((await x.useCase.execute({articleId:'critical-fixture'})).analysis.articleLeaning).toBe('neutral');
 });
 it('requires explicit quoted extremist evidence before retaining an extremist classification',async()=>{
  const biasIndicators=['Lenguaje: "eliminar al enemigo interno"','Encuadre: "una plaga sin excepcion"','Retórica: "deshumaniza a las personas"'];
  const x=setup(article(),analysis({biasIndicators,articleLeaning:'extremista',traceabilityScore:70,biasRaw:8}));
  const result=await x.useCase.execute({articleId:'critical-fixture'});
  expect(result.analysis.articleLeaning).toBe('extremista');expect(result.analysis.biasLeaning).toBe('otra');
 });
 it.each([
  { scenario: 'an empty selection', quotes: [] },
  {
   scenario: 'a full literal quotation',
   quotes: [
    '«En SÃO PAULO,  el cafe\u0301 subió de precio y los comercios adelantaron que esperarían al mes siguiente para revisar la previsión con las cifras nuevas del instituto».',
   ],
  },
 ])('preserves $scenario from the adapter through fresh analysis and cache', async ({ quotes }) => {
  const unselectedQuote = '"Un testigo describió el informe como un comienzo importante".';
  const x = setup(
   article({ content: text + unselectedQuote }),
   analysis({
    mainTopics: ['  Tema   del informe  '],
    factCheck: {
     claims: ['Un hecho relevante'],
     verdict: 'SupportedByArticle',
     reasoning: 'Presente en el texto',
    },
    deep: {
     sections: { known: ['Hecho relevante'], unknown: ['Sin fuente externa'], quotes, risks: [] },
    },
   }),
  );
  const request = { articleId: 'critical-fixture', mode: 'deep' as const };
  const result = await x.useCase.execute(request);
  expect(result.analysis.deep?.sections?.quotes).toEqual(quotes);
  expect(result.analysis.factCheck.claims).toEqual(['Un hecho relevante']);
  expect(result.analysis.mainTopics).toEqual(['Tema del informe']);

  const stored = x.repository.save.mock.calls.find(([saved]) => saved.isAnalyzed)?.[0];
  expect(stored?.getParsedAnalysis()?.deep?.sections?.quotes).toEqual(quotes);
  x.repository.findById.mockResolvedValue(stored);

  const cached = await x.useCase.execute(request);
  expect(cached.analysis.deep?.sections?.quotes).toEqual(quotes);
  expect(x.gemini.analyzeArticle).toHaveBeenCalledOnce();
  expect(x.gemini.generateEmbedding).toHaveBeenCalledOnce();
 });
 it('recovers text after empty preferred wrapper fields and strips HTML entities',async()=>{
  const wrapped=JSON.stringify({content:null,text:[],data:{description:null,body:[],rawText:'El informe dice &#241; y &#xE1;, con &amp; evidencia. '.repeat(30)}});
  const x=setup(article({content:wrapped}));await x.useCase.execute({articleId:'critical-fixture'});
  const prompt=x.gemini.analyzeArticle.mock.calls[0][0].content;
  expect(prompt).toContain('dice ñ y á, con & evidencia');expect(prompt).not.toContain('rawText');
 });
 it('keeps multiply corrupted text bounded without crashing analysis recovery',async()=>{
  let corrupt='©';for(let i=0;i<4;i++)corrupt=Buffer.from(corrupt,'utf8').toString('latin1');
  const x=setup(article(),analysis({mainTopics:[corrupt]}));
  const result=await x.useCase.execute({articleId:'critical-fixture'});
  expect(result.analysis.mainTopics[0]).not.toContain('Ã');expect(result.summary).toBe(summary);
 });
 it('filters residual metadata lines while retaining readable source text',async()=>{
  const x=setup(article({content:'trackingId = fixture\n'+text}));await x.useCase.execute({articleId:'critical-fixture'});
  const prompt=x.gemini.analyzeArticle.mock.calls[0][0].content;
  expect(prompt).not.toContain('trackingId');expect(prompt).toContain('El informe describe');
 });
});


describe('public normalization recovery and bounded reliability comments', () => {
 it('keeps a usable analysis if the native mojibake decoder fails for one provider topic', async () => {
  const corrupt = 'Tema \u00c3\u00b1 pendiente';
  const from = Buffer.from;
  let failures = 0;
  const decoder = vi.spyOn(Buffer, 'from').mockImplementation(((...args: unknown[]) => {
   if (args[0] === corrupt && args[1] === 'latin1') { failures++; throw new TypeError('Synthetic codec failure'); }
   return Reflect.apply(from, Buffer, args);
  }) as typeof Buffer.from);
  try {
   const x = setup(article(), analysis({ mainTopics: [corrupt] }));
   const result = await x.useCase.execute({ articleId: 'critical-fixture' });
   expect(failures).toBeGreaterThan(0);expect(result.analysis.mainTopics).toContain(corrupt);
   expect(result.summary).toBe(summary);expect(x.gemini.analyzeArticle).toHaveBeenCalledOnce();
   expect(x.repository.save.mock.calls.some(([saved]) => saved.isAnalyzed)).toBe(true);
  } finally { decoder.mockRestore(); }
 });
 it.each([
  { length: 1500, verdict: 'SupportedByArticle', traceability: 80, score: 90, attribution: true },
  { length: 1500, verdict: 'SupportedByArticle', traceability: 10, score: 25, attribution: false },
  { length: 500, verdict: 'InsufficientEvidenceInArticle', traceability: 10, score: 25, attribution: false },
  { length: 1500, verdict: 'InsufficientEvidenceInArticle', traceability: 45, score: 55, attribution: true },
  { length: 1500, verdict: 'NotSupportedByArticle', traceability: 80, score: 75, attribution: true },
 ])('bounds reliability comments for public analysis %j', async row => {
  const body = (row.attribution ? 'Segun el informe oficial se describe el contexto. ' : 'La jornada avanza mientras la ciudad observa el debate. ').repeat(50).slice(0, row.length);
  const x = setup(article({ content: body }), analysis({ reliabilityScore: row.score, traceabilityScore: row.traceability,
   factualityStatus: row.verdict === 'SupportedByArticle' ? 'plausible_but_unverified' : 'no_determinable',
   evidence_needed: ['Documento primario '.repeat(200), 'Citas directas '.repeat(200), 'Contexto independiente '.repeat(200)],
   factCheck: { claims: ['Se describe una jornada'], verdict: row.verdict, reasoning: 'La afirmacion se encuentra en el texto' } }));
  const result = await x.useCase.execute({ articleId: 'critical-fixture' });
  expect(result.analysis.reliabilityComment).toMatch(/^Fiabilidad /);expect(result.analysis.reliabilityComment!.length).toBeLessThanOrEqual(220);
  expect(result.analysis.reliabilityComment).toMatch(/sin verificacion externa|no verificable|trazabilidad|evidencia interna/);
  expect(result.analysis.reliabilityComment).not.toContain('Documento primario Documento');
  expect(x.gemini.analyzeArticle).toHaveBeenCalledOnce();
 });
 it('preserves recovery when source HTML contains no readable text', async () => {
  const x = setup(article({ content: '<div></div>'.repeat(150) }));
  const result = await x.useCase.execute({ articleId: 'critical-fixture' });
  expect(result.summary.length).toBeGreaterThan(0);expect(x.gemini.analyzeArticle).toHaveBeenCalledOnce();
 });
});
