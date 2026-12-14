import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createServer } from '../../src/infrastructure/http/server';
import { ManagedRssWorker } from '../../src/infrastructure/admin/managed-rss.worker';
import { getPrismaClient } from '../../src/infrastructure/persistence/prisma.client';

describe('D2 full HTTP administrative authorization', () => {
  const app = createServer();
  const prisma = getPrismaClient();
  const ingest = vi.spyOn(ManagedRssWorker.prototype, 'category');
  const sync = vi.spyOn(ManagedRssWorker.prototype, 'sync');
  beforeAll(() => { ingest.mockClear(); sync.mockClear(); });
  afterAll(() => { ingest.mockRestore(); sync.mockRestore(); });

  it('returns the explicit administrative session without creating a local user', async () => {
    const before = await prisma.user.count();
    const response = await request(app).get('/api/admin/session').set('Authorization', 'Bearer test-token-admin');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data: { admin: true, uid: 'test-user-admin' } });
    expect(await prisma.user.count()).toBe(before);
  });

  it.each(['/api/admin/session', '/api/admin/feed-management', '/api/admin/ai-usage/overview', '/api/admin/ai-usage/runs', '/api/admin/ai-usage/prompts', '/api/admin/ai-usage/compare'])('denies anonymous and ordinary identities before private work: %s', async (path) => {
    const before = await prisma.user.count();
    expect((await request(app).get(path).set('x-admin-secret', 'integration-admin-fixture')).status).toBe(401);
    expect((await request(app).get(path).set('Authorization', 'Bearer test-token-generic').set('x-admin-secret', 'integration-admin-fixture')).status).toBe(403);
    expect(await prisma.user.count()).toBe(before);
    expect(ingest).not.toHaveBeenCalled();
    expect(sync).not.toHaveBeenCalled();
  });

  it.each(['/api/analyze/batch', '/api/ingest/trigger', '/api/admin/feed-management'])('denies costly operational requests without side effects: %s', async (path) => {
    expect((await request(app).post(path)).status).toBe(401);
    expect((await request(app).post(path).set('Authorization', 'Bearer test-token-generic')).status).toBe(403);
    expect(ingest).not.toHaveBeenCalled();
    expect(sync).not.toHaveBeenCalled();
  });

  it('does not trigger ingestion for a public read', async () => {
    expect((await request(app).get('/api/news?limit=1')).status).toBe(200);
    expect(ingest).not.toHaveBeenCalled();
    expect(sync).not.toHaveBeenCalled();
  });
});
