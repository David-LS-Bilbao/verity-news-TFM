import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { ANALYSIS_PROMPT_VERSION } from '../../../../src/domain/services/article-analysis-freshness';
import { NewsArticle } from '../../../../src/domain/entities/news-article.entity';
import { AnalyzeArticleUseCase } from '../../../../src/application/use-cases/analyze-article.usecase';
import { NewsController } from '../../../../src/infrastructure/http/controllers/news.controller';
import { SearchController } from '../../../../src/infrastructure/http/controllers/search.controller';
import { AnalyzeController } from '../../../../src/infrastructure/http/controllers/analyze.controller';
import { createNewsRoutes } from '../../../../src/infrastructure/http/routes/news.routes';
import { createSearchRoutes } from '../../../../src/infrastructure/http/routes/search.routes';
import { createAnalyzeRoutes } from '../../../../src/infrastructure/http/routes/analyze.routes';
import { canViewDeepAnalysis, sanitizeArticleAnalysis, parsePublicArticleAnalysis } from '../../../../src/infrastructure/http/dto/article-analysis.dto';
const identity = vi.hoisted(() => ({ verify: vi.fn(), account: vi.fn(), upsert: vi.fn(), reserve: vi.fn(), complete: vi.fn() }));
vi.mock('../../../../src/infrastructure/external/firebase.admin', () => ({ firebaseAuth: { verifyIdToken: identity.verify, getUser: identity.account } }));
vi.mock('../../../../src/infrastructure/persistence/prisma.client', () => ({ getPrismaClient: () => ({ user: { upsert: identity.upsert } }) }));
vi.mock('../../../../src/infrastructure/monitoring/user-stats-tracker', () => ({ UserStatsTracker: { reserveUsage: identity.reserve, completeUsage: identity.complete, releaseUsage: vi.fn(), incrementSearches: vi.fn().mockResolvedValue(undefined) } }));
const id = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
const cached = {
 summary: 'Resumen editorial suficientemente largo para conservar el analisis compartido ya generado, sin necesidad de regenerar ni de acceder a ningun proveedor de IA.',
 analysisModeUsed: 'deep', biasRaw: 0, biasScoreNormalized: 0, biasScore: 0, reliabilityScore: 75, traceabilityScore: 80,
 biasIndicators: Array.from({ length: 8 }, (_, i) => 'Texto: "cita literal numero ' + i + '"'),
 factCheck: { claims: Array.from({ length: 10 }, (_, i) => 'Claim ' + i), verdict: 'SupportedByArticle', reasoning: 'Respaldo interno' },
 deep: { sections: { known: ['DEEP_PRIVATE'], unknown: ['Sin contraste externo'], quotes: ['cita literal numero 1'], risks: ['Interpretacion limitada'] } },
 internal_reasoning: 'INTERNAL_PRIVATE', nested: { internalReasoning: 'INTERNAL_PRIVATE', deep: { sections: { known: ['NESTED_DEEP_PRIVATE'] } } },
};
function signed(plan: 'FREE' | 'PREMIUM', entitlement: boolean, admin = false) {
 identity.verify.mockResolvedValue({ uid: 'reader', email: 'reader@example.invalid', admin });
 identity.account.mockResolvedValue({ uid: 'reader', email: 'reader@example.invalid', disabled: false, customClaims: { admin } });
 identity.upsert.mockResolvedValue({ id: 'reader', email: 'reader@example.invalid', name: null, picture: null, subscriptionPlan: plan, preferences: { entitlements: { deepAnalysis: entitlement } }, usageStats: {}, createdAt: new Date() });
}
function fixture(promptVersion?: string) {
 const article = NewsArticle.reconstitute({ id, title: 'Horario municipal de prueba', description: 'Extracto publico', content: 'El informe explica los horarios del centro municipal y sus condiciones de acceso. '.repeat(40), url: 'https://fixture.example.invalid/article', urlToImage: null, source: 'Fuente de pruebas', author: null, publishedAt: new Date('2026-11-14'), category: 'general', topicId: null, language: 'es', embedding: null, summary: cached.summary, biasScore: 0, analysis: JSON.stringify({ ...cached, promptVersion }), analyzedAt: new Date('2026-11-14'), internalReasoning: 'INTERNAL_PRIVATE', isFavorite: false, fetchedAt: new Date('2026-11-14'), updatedAt: new Date('2026-11-14'), accessStatus: 'PUBLIC', analysisBlocked: false });
 const repository = { findById: vi.fn().mockResolvedValue(article), findAll: vi.fn().mockResolvedValue([article]), searchArticles: vi.fn().mockResolvedValue([article]), count: vi.fn().mockResolvedValue(1), countFiltered: vi.fn().mockResolvedValue(1), getUserUnlockedArticleIds: vi.fn().mockResolvedValue(new Set([id])), getUserFavoriteArticleIds: vi.fn().mockResolvedValue(new Set([id])), addFavoriteForUser: vi.fn().mockResolvedValue(undefined), save: vi.fn().mockResolvedValue(undefined) };
 const provider = { analyzeArticle: vi.fn(), generateEmbedding: vi.fn() }, scraper = { scrapeUrl: vi.fn() };
 const useCase = new AnalyzeArticleUseCase(repository as never, provider as never, scraper as never, {} as never, {} as never);
 const app = express(); app.use(express.json());
 app.use('/api/news', createNewsRoutes(new NewsController(repository as never, { execute: vi.fn() } as never)));
 app.use('/api/search', createSearchRoutes(new SearchController({ execute: vi.fn().mockResolvedValue({ query: 'test', results: [article], totalFound: 1 }) } as never, repository)));
 app.use('/api/analyze', createAnalyzeRoutes(new AnalyzeController(useCase)));
 return { app, provider, scraper };
}
beforeEach(() => { vi.clearAllMocks(); identity.reserve.mockResolvedValue({ key: 'own-request' }); identity.complete.mockResolvedValue(undefined); });

describe('viewer projection of a shared deep cache', () => {
 it.each([undefined, null, {}, { subscriptionPlan: 'FREE' }, { subscriptionPlan: 'FREE', admin: true }, { subscriptionPlan: 'FREE', entitlements: { deepAnalysis: 'true' } }])('fails closed for viewer %j without mutating cached provenance', viewer => {
  expect(canViewDeepAnalysis(viewer)).toBe(false);
  const result = sanitizeArticleAnalysis(cached, viewer) as typeof cached;
  expect(result).not.toHaveProperty('deep'); expect(result.nested).not.toHaveProperty('deep'); expect(result.factCheck.claims).toHaveLength(5); expect(result.biasIndicators).toHaveLength(5); expect(result.analysisModeUsed).toBe('deep'); expect(result.biasScore).toBe(cached.biasScore); expect(JSON.stringify(result)).not.toContain('PRIVATE');
  expect(cached.deep.sections.known).toEqual(['DEEP_PRIVATE']); expect(cached.factCheck.claims).toHaveLength(10);
 });
 it.each([{ subscriptionPlan: 'PREMIUM' }, { subscriptionPlan: 'FREE', entitlements: { deepAnalysis: true } }])('keeps deep sections for entitled viewer %j', viewer => {
  expect(canViewDeepAnalysis(viewer)).toBe(true); const result = sanitizeArticleAnalysis(cached, viewer) as typeof cached;
  expect(result.deep.sections.known).toEqual(['DEEP_PRIVATE']); expect(result.factCheck.claims).toHaveLength(10); expect(result.biasIndicators).toHaveLength(8); expect(JSON.stringify(result)).not.toContain('INTERNAL_PRIVATE');
 });
 it('keeps malformed or absent serialized analysis unavailable', () => { expect(parsePublicArticleAnalysis(null)).toBeNull(); expect(parsePublicArticleAnalysis('{bad')).toBeNull(); });
 it.each([['FREE', false, false], ['FREE', false, true], ['PREMIUM', false, false], ['FREE', true, false]] as const)('projects every read and standard cache response for %s entitlement=%s admin=%s', async (plan, entitlement, admin) => {
  signed(plan, entitlement, admin); const { app, provider, scraper } = fixture(); const deepAllowed = plan === 'PREMIUM' || entitlement;
  for (const path of ['/api/news', '/api/news?favorite=true', '/api/news/' + id, '/api/news/search?q=horario', '/api/search?q=horario']) {
   const response = await request(app).get(path).set('Authorization', 'Bearer current-session'); expect(response.status).toBe(200);
   const analysis = path.startsWith('/api/search?') ? response.body.data.results[0].analysis : Array.isArray(response.body.data) ? response.body.data[0].analysis : response.body.data.analysis;
   expect(analysis.analysisModeUsed).toBe('deep'); expect(analysis.biasScore).toBe(0); expect(analysis.factCheck.claims).toHaveLength(deepAllowed ? 10 : 5);
   if (deepAllowed) expect(analysis.deep.sections.known).toEqual(['DEEP_PRIVATE']); else expect(JSON.stringify(analysis)).not.toContain('DEEP_PRIVATE');
   expect(JSON.stringify(analysis)).not.toContain('INTERNAL_PRIVATE');
  }
  const standard = await request(app).post('/api/analyze/article').set('Authorization', 'Bearer current-session').send({ articleId: id, mode: 'standard' }); expect(standard.status).toBe(200);
  expect(standard.body.data.analysis.analysisModeUsed).toBe('deep'); expect(standard.body.data.analysis.factCheck.claims.length).toBeLessThanOrEqual(deepAllowed ? 10 : 5);
  if (deepAllowed) expect(standard.body.data.analysis.deep).toBeDefined(); else expect(standard.body.data.analysis.deep).toBeUndefined();
  expect(provider.analyzeArticle).not.toHaveBeenCalled(); expect(provider.generateEmbedding).not.toHaveBeenCalled(); expect(scraper.scrapeUrl).not.toHaveBeenCalled();
 });
 it.each([[ANALYSIS_PROMPT_VERSION, 'current'], ['1.0.0', 'previous'], [undefined, 'unversioned']] as const)('reports %s as %s only for the unlocked reader', async (version, status) => {
  signed('FREE', false);
  const { app, provider } = fixture(version);
  const reader = await request(app).get('/api/news/' + id).set('Authorization', 'Bearer current-session');
  expect(reader.status).toBe(200);
  expect(reader.body.data.analysisFreshness).toBe(status);
  expect(reader.body.data.analysis).not.toHaveProperty('promptVersion');
  expect(reader.body.data.analysis).not.toHaveProperty('__standardAnalysis');
  const guest = await request(app).get('/api/news/' + id);
  expect(guest.body.data.analysis).toBeNull();
  expect(guest.body.data).not.toHaveProperty('analysisFreshness');
  expect(provider.analyzeArticle).not.toHaveBeenCalled();
 });
 it('keeps guest analysis null and rejects FREE deep requests before generation or usage reservation', async () => {
  const { app, provider } = fixture(); const guest = await request(app).get('/api/news/' + id); expect(guest.status).toBe(200); expect(guest.body.data.analysis).toBeNull();
  signed('FREE', false); const denied = await request(app).post('/api/analyze/article').set('Authorization', 'Bearer current-session').send({ articleId: id, mode: 'deep', refresh: true }); expect(denied.status).toBe(403); expect(identity.reserve).not.toHaveBeenCalled(); expect(provider.analyzeArticle).not.toHaveBeenCalled();
 });
});

const policyMock=vi.hoisted(()=>vi.fn(async()=>null as null|{plan:'FREE'|'PREMIUM'|null,deepAnalysis:boolean|null,startsAt:string,expiresAt:string|null}));
vi.mock('../../../../src/infrastructure/admin/admin-access.effective',()=>({readAdminAccessOverride:policyMock}));
beforeEach(()=>{policyMock.mockReset().mockResolvedValue(null);});
it('expires a temporal feature grant in authenticated article/search projections without regenerating analysis',async()=>{
 vi.useFakeTimers({toFake:['Date']});
 try{
  vi.setSystemTime(new Date('2026-12-14T12:00:00Z'));
  policyMock.mockResolvedValue({plan:null,deepAnalysis:true,startsAt:'2026-12-14T11:00:00.000Z',expiresAt:'2026-12-14T13:00:00.000Z'});
  signed('FREE',false);const {app,provider}=fixture(ANALYSIS_PROMPT_VERSION);
  const active=await request(app).get('/api/news/'+id).set('Authorization','Bearer signed');expect(active.status).toBe(200);expect(active.body.data.analysis.deep).toBeDefined();
  vi.setSystemTime(new Date('2026-12-14T13:00:00Z'));
  const expired=await request(app).get('/api/news/'+id).set('Authorization','Bearer signed');expect(expired.status).toBe(200);expect(expired.body.data.analysis.deep).toBeUndefined();
  expect(JSON.stringify(expired.body)).not.toContain('DEEP_PRIVATE');expect(provider.analyzeArticle).not.toHaveBeenCalled();
 }finally{vi.useRealTimers();}
});
