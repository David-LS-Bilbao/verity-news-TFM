import { afterAll, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import guard from '../../../../tests/harness/database-guard.cjs';
import { createServer } from '../../src/infrastructure/http/server';

// The guard is repeated before creating the dedicated inspection client. No existing database is accepted.
const databaseUrl = guard.requireIntegrationDatabase({ module: 'mba', env: process.env });
const inspection = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
const app = createServer();
afterAll(async () => { await inspection.$disconnect(); });

async function snapshot() {
  const data = await Promise.all([
    inspection.country.findMany({ orderBy: { id: 'asc' } }),
    inspection.outlet.findMany({ orderBy: { id: 'asc' } }),
    inspection.rssFeed.findMany({ orderBy: { id: 'asc' } }),
    inspection.article.findMany({ orderBy: { id: 'asc' } }),
    inspection.articleBiasAnalysis.findMany({ orderBy: { id: 'asc' } }),
    inspection.aiPromptVersion.findMany({ orderBy: { id: 'asc' } }),
    inspection.aiModelPricing.findMany({ orderBy: { id: 'asc' } }),
    inspection.aiOperationRun.findMany({ orderBy: { id: 'asc' } }),
  ]);
  return createHash('sha256').update(JSON.stringify(data, (_key, value) => typeof value === 'bigint' ? value.toString() : value)).digest('hex');
}

describe('administrative MBA overview with real disposable PostgreSQL and fixture identity', () => {
  it('returns own current aggregates and leaves all domain/observability rows unchanged', async () => {
    const before = await snapshot();
    const response = await request(app).get('/api/admin/overview').set('Authorization', 'Bearer fixture-admin');
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.meta.partial).toBe(false);
    expect(response.body.data.module).toBe('mba');
    expect(response.body.data.metrics.countries.value).toBe(await inspection.country.count());
    expect(response.body.data.metrics.outlets.value).toBe(await inspection.outlet.count());
    expect(response.body.data.metrics.feeds.value).toBe(await inspection.rssFeed.count());
    expect(response.body.data.metrics.activeFeeds.value).toBe(await inspection.rssFeed.count({ where: { isActive: true } }));
    expect(response.body.data.metrics.articles.value).toBe(await inspection.article.count());
    expect(response.body.data.metrics.databaseBytes.value).toBeGreaterThan(0);
    expect(await snapshot()).toBe(before);
  });
  it('denies anonymous and reader identities without changing rows or creating operation history', async () => {
    const before = await snapshot();
    expect((await request(app).get('/api/admin/overview')).status).toBe(401);
    expect((await request(app).get('/api/admin/overview').set('Authorization', 'Bearer fixture-reader')).status).toBe(403);
    expect(await snapshot()).toBe(before);
  });
});
