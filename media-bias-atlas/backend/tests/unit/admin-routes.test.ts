import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const fixture = vi.hoisted(() => ({ handler: vi.fn((_req, res) => res.status(200).json({ ok: true })), currentOwner: false, currentCapabilities: ['mba.write','sources.sync','mba.ai.request'] as string[] }));
vi.mock('../../src/infrastructure/auth/firebase-admin', () => ({ getAdminAuth: () => ({
  verifyIdToken: async (token: string) => ({ uid: 'actor', admin: token !== 'reader', owner: token === 'owner', ...(token.startsWith('delegate-') ? {adminCapabilities:[token.slice(9)]} : {}) }),
  getUser: async () => ({ uid: 'actor', disabled: false, customClaims: { admin: true, owner:fixture.currentOwner, adminCapabilities:fixture.currentCapabilities } }),
}) }));
vi.mock('../../src/infrastructure/observability', () => ({ aiObservabilityService: {} }));
vi.mock('../../src/infrastructure/http/controllers/CountryController', () => ({ CountryController: class { list = fixture.handler; listOutlets = fixture.handler; } }));
vi.mock('../../src/infrastructure/http/controllers/OutletController', () => ({ OutletController: class { getById = fixture.handler; create = fixture.handler; getBiasProfile = fixture.handler; } }));
vi.mock('../../src/infrastructure/http/controllers/RssFeedController', () => ({ RssFeedController: { listFeeds: fixture.handler, addFeed: fixture.handler, classifyFeed: fixture.handler } }));
vi.mock('../../src/infrastructure/http/controllers/SyncController', () => ({ SyncController: { syncFeed: fixture.handler } }));
vi.mock('../../src/infrastructure/http/controllers/ArticleController', () => ({ ArticleController: { listByFeed: fixture.handler, classifyArticle: fixture.handler } }));
vi.mock('../../src/infrastructure/http/controllers/BiasAnalysisController', () => ({ BiasAnalysisController: { getFeedBiasSummary: fixture.handler, analyzeFeed: fixture.handler, analyzeArticle: fixture.handler, getArticleBiasAnalysis: fixture.handler } }));
vi.mock('../../src/infrastructure/http/controllers/AdminAiUsageController', () => ({ AdminAiUsageController: class { getOverview = fixture.handler; getRuns = fixture.handler; getPrompts = fixture.handler; getComparison = fixture.handler; } }));
import { setupRoutes } from '../../src/infrastructure/http/routes';
let app: ReturnType<typeof express>;
const writes = ['/outlets', '/outlets/id/feeds', '/feeds/id/sync', '/feeds/id/classify-political', '/feeds/id/analyze-bias', '/articles/id/classify-political', '/articles/id/analyze-bias'];
beforeEach(() => { fixture.currentOwner=false;fixture.currentCapabilities=['mba.write','sources.sync','mba.ai.request'];app = express(); setupRoutes(app); fixture.handler.mockClear(); vi.stubEnv('ADMIN_API_SECRET', 'fixture-server-secret'); vi.stubEnv('BIAS_AI_PROVIDER', 'disabled'); });
describe('MBA route authorization wiring', () => {
  it.each(writes)('protects POST %s before calling its controller', async (path) => {
    expect((await request(app).post('/api' + path)).status).toBe(401);
    expect((await request(app).post('/api' + path).set('Authorization', 'Bearer reader')).status).toBe(403);
    expect(fixture.handler).not.toHaveBeenCalled();
    expect((await request(app).post('/api' + path).set('Authorization', 'Bearer admin')).status).toBe(403);
    expect(fixture.handler).not.toHaveBeenCalled();
    const capability=path.endsWith('/sync')?'sources.sync':path.endsWith('classify-political')||path.endsWith('analyze-bias')?'mba.ai.request':'mba.write';
    expect((await request(app).post('/api' + path).set('Authorization', 'Bearer delegate-'+capability)).status).toBe(capability === 'mba.ai.request' ? 503 : 410);
    expect(fixture.handler).not.toHaveBeenCalled();
  });
  it.each(['overview', 'runs', 'prompts', 'compare'])('requires BOTH admin identity and internal secret for %s', async (endpoint) => {
    const url = '/api/admin/ai-usage/' + endpoint;
    expect((await request(app).get(url).set('x-admin-secret', 'fixture-server-secret')).status).toBe(401);
    expect((await request(app).get(url).set('x-admin-secret', 'fixture-server-secret').set('Authorization', 'Bearer reader')).status).toBe(403);
    expect((await request(app).get(url).set('Authorization', 'Bearer admin')).status).toBe(401);
    expect(fixture.handler).not.toHaveBeenCalled();
    expect((await request(app).get(url).set('x-admin-secret', 'fixture-server-secret').set('Authorization', 'Bearer admin')).status).toBe(200);
    expect(fixture.handler).toHaveBeenCalledOnce();
  });
  it.each(['/countries', '/countries/ES/outlets', '/outlets/id', '/outlets/id/bias-profile', '/outlets/id/feeds', '/feeds/id/articles', '/feeds/id/bias-summary', '/articles/id/bias-analysis'])('keeps cached/public reading available at %s', async (path) => {
    expect((await request(app).get('/api' + path)).status).toBe(200);
    expect(fixture.handler).toHaveBeenCalledOnce();
  });
  it('does not accept a scheduler secret as admin source credential', async () => {
    vi.stubEnv('ADMIN_API_SECRET', ''); vi.stubEnv('CRON_SECRET', 'scheduler-only');
    expect((await request(app).get('/api/admin/ai-usage/overview').set('Authorization', 'Bearer admin').set('x-cron-secret', 'scheduler-only')).status).toBe(401);
    expect(fixture.handler).not.toHaveBeenCalled();
  });
});


describe('MBA legacy write routes cannot bypass delegated scopes',()=>{
 it.each(writes)('denies wrong scope and stale current delegation at %s',async path=>{
  const needed=path.endsWith('/sync')?'sources.sync':path.endsWith('classify-political')||path.endsWith('analyze-bias')?'mba.ai.request':'mba.write';
  const wrong=needed==='mba.write'?'sources.sync':'mba.write';
  expect((await request(app).post('/api'+path).set('Authorization','Bearer delegate-'+wrong)).status).toBe(403);
  fixture.currentCapabilities=[];
  expect((await request(app).post('/api'+path).set('Authorization','Bearer delegate-'+needed)).status).toBe(403);
  expect(fixture.handler).not.toHaveBeenCalled();
 });
 it.each(writes)('current owner passes auth but cannot bypass retirement or offline policy at %s',async path=>{
  fixture.currentOwner=true;fixture.currentCapabilities=[];
  expect((await request(app).post('/api'+path).set('Authorization','Bearer owner')).status).toBe(path.includes('classify-political') || path.includes('analyze-bias') ? 503 : 410);
  expect(fixture.handler).not.toHaveBeenCalled();
 });
 it('old signed owner cannot retain authority after its current claim is removed',async()=>{
  expect((await request(app).post('/api/outlets').set('Authorization','Bearer owner')).status).toBe(403);expect(fixture.handler).not.toHaveBeenCalled();
 });
});
