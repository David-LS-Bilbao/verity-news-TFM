import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createAdminAiUsageRoutes } from '../../../../src/infrastructure/http/routes/admin-ai-usage.routes';
import { createIngestRoutes } from '../../../../src/infrastructure/http/routes/ingest.routes';
import { createAnalyzeRoutes } from '../../../../src/infrastructure/http/routes/analyze.routes';
import { firebaseAuth } from '../../../../src/infrastructure/external/firebase.admin';
const endpoints = ['overview', 'runs', 'prompts', 'compare'];
describe('Administrative routes direct access', () => {
  let app: ReturnType<typeof express>;
  const query = vi.fn(async (_req, res) => { res.json({ success: true, data: {} }); });
  beforeEach(() => {
    vi.clearAllMocks(); vi.stubEnv('ADMIN_API_SECRET', 'fixture-admin-secret'); vi.stubEnv('CRON_SECRET', 'fixture-cron-secret');
    vi.spyOn(firebaseAuth, 'verifyIdToken').mockResolvedValue({ uid: 'admin-fixture', admin: true } as any);
    vi.spyOn(firebaseAuth, 'getUser').mockResolvedValue({ uid: 'admin-fixture', disabled: false, customClaims: { admin: true } } as any);
    app = express();
    app.use('/api/admin/ai-usage', createAdminAiUsageRoutes({ getOverview: query, getRuns: query, getPrompts: query, getComparison: query } as any));
    app.use('/api/ingest', createIngestRoutes({ triggerPublicIngest: query } as any));
    app.use('/api/analyze', createAnalyzeRoutes({ analyzeArticle: query, analyzeBatch: query, getStats: query } as any));
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });
  it.each(endpoints)('denies %s without identity even with internal secret', async (endpoint) => {
    expect((await request(app).get(`/api/admin/ai-usage/${endpoint}`).set('x-admin-secret', 'fixture-admin-secret')).status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });
  it.each(endpoints)('denies ordinary authenticated users on %s before queries', async (endpoint) => {
    vi.mocked(firebaseAuth.verifyIdToken).mockResolvedValue({ uid: 'reader-fixture' } as any);
    vi.mocked(firebaseAuth.getUser).mockResolvedValue({ uid: 'reader-fixture', disabled: false } as any);
    expect((await request(app).get(`/api/admin/ai-usage/${endpoint}`).set('Authorization', 'Bearer reader-token').set('x-admin-secret', 'fixture-admin-secret')).status).toBe(403);
    expect(query).not.toHaveBeenCalled();
  });
  it.each(endpoints)('permits verified admin and internal secret on %s', async (endpoint) => {
    expect((await request(app).get(`/api/admin/ai-usage/${endpoint}`).set('Authorization', 'Bearer signed-admin').set('x-admin-secret', 'fixture-admin-secret')).status).toBe(200);
    expect(query).toHaveBeenCalledOnce();
  });
  it.each([undefined, 'wrong-secret', 'fixture-cron-secret'])('rejects absent or incorrect administrative secret: %s', async (secret) => {
    const call = request(app).get('/api/admin/ai-usage/overview').set('Authorization', 'Bearer signed-admin');
    if (secret) call.set('x-admin-secret', secret);
    expect((await call).status).toBe(401); expect(query).not.toHaveBeenCalled();
  });
  it('does not fall back to CRON_SECRET', async () => {
    vi.stubEnv('ADMIN_API_SECRET', '');
    expect((await request(app).get('/api/admin/ai-usage/overview').set('Authorization', 'Bearer signed-admin').set('x-cron-secret', 'fixture-cron-secret')).status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });
  it('protects bulk analysis while retaining public stats', async () => {
    expect((await request(app).post('/api/analyze/batch')).status).toBe(401); expect(query).not.toHaveBeenCalled();
    expect((await request(app).get('/api/analyze/stats')).status).toBe(200); expect(query).toHaveBeenCalledOnce();
  });
  it('does not grant bulk analysis to premium readers', async () => {
    vi.mocked(firebaseAuth.verifyIdToken).mockResolvedValue({ uid: 'reader-fixture', subscriptionPlan: 'PREMIUM' } as any);
    vi.mocked(firebaseAuth.getUser).mockResolvedValue({ uid: 'reader-fixture', disabled: false } as any);
    expect((await request(app).post('/api/analyze/batch').set('Authorization', 'Bearer signed-reader')).status).toBe(403); expect(query).not.toHaveBeenCalled();
  });
  it('protects ingestion trigger against anonymous and ordinary sessions', async () => {
    expect((await request(app).post('/api/ingest/trigger')).status).toBe(401);
    vi.mocked(firebaseAuth.verifyIdToken).mockResolvedValue({ uid: 'reader-fixture' } as any);
    vi.mocked(firebaseAuth.getUser).mockResolvedValue({ uid: 'reader-fixture', disabled: false } as any);
    expect((await request(app).post('/api/ingest/trigger').set('Authorization', 'Bearer reader-token')).status).toBe(403);
    expect(query).not.toHaveBeenCalled();
  });
  it('permits an explicitly delegated ingestion trigger without publishing the cron secret', async () => {
    vi.mocked(firebaseAuth.verifyIdToken).mockResolvedValue({uid:'admin-fixture',admin:true,adminCapabilities:['sources.sync']} as any);
    vi.mocked(firebaseAuth.getUser).mockResolvedValue({uid:'admin-fixture',disabled:false,customClaims:{admin:true,adminCapabilities:['sources.sync']}} as any);
    expect((await request(app).post('/api/ingest/trigger').set('Authorization', 'Bearer signed-admin').send({ categories: ['general'] })).status).toBe(200);
    expect(query).toHaveBeenCalledOnce();
  });
  it('a read-only administrator cannot trigger global ingestion or batch AI',async()=>{
    expect((await request(app).post('/api/ingest/trigger').set('Authorization','Bearer signed-admin')).status).toBe(403);
    expect((await request(app).post('/api/analyze/batch').set('Authorization','Bearer signed-admin')).status).toBe(403);
    expect(query).not.toHaveBeenCalled();
  });
  it('validates the trigger payload shape', async () => {
    const { publicTriggerSchema } = await import('../../../../src/infrastructure/http/schemas/ingest.schema');
    expect(() => publicTriggerSchema.parse({ categories: 'invalid' })).toThrow();
  });
  it('permits verified owner bulk analysis', async () => {
    vi.mocked(firebaseAuth.verifyIdToken).mockResolvedValue({uid:'admin-fixture',admin:true,owner:true} as any);
    vi.mocked(firebaseAuth.getUser).mockResolvedValue({uid:'admin-fixture',disabled:false,customClaims:{admin:true,owner:true}} as any);
    expect((await request(app).post('/api/analyze/batch').set('Authorization', 'Bearer signed-admin')).status).toBe(200);
    expect(firebaseAuth.verifyIdToken).toHaveBeenCalledWith('signed-admin', true); expect(query).toHaveBeenCalledOnce();
  });
});
