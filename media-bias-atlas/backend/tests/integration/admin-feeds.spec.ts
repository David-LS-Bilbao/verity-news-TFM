import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import guard from '../../../../tests/harness/database-guard.cjs';
import { prisma } from '../../src/infrastructure/database/prismaClient';
import { createServer } from '../../src/infrastructure/http/server';

guard.requireIntegrationDatabase({ module: 'mba', env: process.env });
const rss = vi.hoisted(() => vi.fn(async (_url: string): Promise<{ items: unknown[] }> => {
  throw Error('unexpected RSS');
}));
vi.mock('../../src/infrastructure/admin/feed-runtime', async importOriginal => ({
  ...await importOriginal<typeof import('../../src/infrastructure/admin/feed-runtime')>(), readRss: rss,
}));

const app = createServer();
const endpoint = '/api/admin/feed-management';
const countryId = randomUUID();
const writer = 'fixture-admin-mba-writer', syncer = 'fixture-admin-sync';
const reason = 'Comprobar el catálogo de pruebas';
const create = { id: null, expectedVersion: null, reason };
const post = (body: object, key: string = randomUUID(), actor = writer) =>
  request(app).post(endpoint).set('Authorization', 'Bearer ' + actor).set('Idempotency-Key', key).send(body);
async function list() {
  const res = await request(app).get(endpoint).set('Authorization', 'Bearer fixture-admin');
  expect(res.status).toBe(200);
  expect(res.body.meta.partial).toBe(false);
  return res.body.data;
}
beforeAll(async () => {
  await prisma.country.create({ data: { id: countryId, code: 'XQ', name: 'Feed fixture' } });
});
afterAll(async () => { await prisma.$disconnect(); });

describe('MBA feed administration against disposable PostgreSQL', () => {
  it('audits creation, detects conflicts, counts unique rows, shows observed samples and respects pauses', async () => {
    const outlet = { ...create, action: 'outlet', countryId, name: 'Test News', websiteUrl: null };
    expect((await post(outlet, randomUUID(), syncer)).status).toBe(403);
    const key = randomUUID();
    const res = await post(outlet, key);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('COMPLETED');
    expect((await post(outlet, key)).body).toMatchObject({ data: res.body.data });
    expect((await post({ ...outlet, name: 'Other' }, key)).body.error.code).toBe('IDEMPOTENCY_CONFLICT');
    const view = await list();
    const outletId = view.outlets.find((o: any) => o.countryId === countryId).id;
    expect(view.audit.filter((a: any) => a.id === res.body.data.id)).toEqual([
      expect.objectContaining({ action: 'outlet', target: outletId, reason, actorUid: writer }),
    ]);
    const feed = { ...create, action: 'feed', outletId, category: 'Noticias', active: true, url: 'https://rss.example.org/feed' };
    expect((await post(feed)).body.data.status).toBe('COMPLETED');
    expect((await post(feed)).body.error.code).toBe('DUPLICATE_FEED');
    const row = async () => (await list()).feeds.find((f: any) => f.outletId === outletId);
    const first = await row();
    const sync = { id: first.id, expectedVersion: first.version, reason, action: 'sync' };
    const syncKey = randomUUID();
    const item = { title: 'Artículo', link: 'https://rss.example.org/item', isoDate: '2026-11-13T04:00:00.000Z' };
    expect((await post(sync)).status).toBe(403);
    expect(rss).not.toHaveBeenCalled();
    let pending: string | null = null;
    let competing: string | null = null;
    rss.mockImplementationOnce(async () => {
      pending = (await list()).history[0].status;
      competing = (await post(sync, randomUUID(), syncer)).body.error?.code;
      return { items: [item, item, { title: 'Invalid' }] };
    });
    const firstSync = await post(sync, syncKey, syncer);
    expect(firstSync.status).toBe(200);
    expect(pending).toBe('PENDING');
    expect(competing).toBe('OPERATION_IN_PROGRESS');
    expect(firstSync.body.data.status).toBe('PARTIAL');
    expect((await post(sync, syncKey, syncer)).body.data).toEqual(firstSync.body.data);
    expect(rss).toHaveBeenCalledOnce();
    expect((await list()).history[0]).toMatchObject({ feedId: first.id, status: 'PARTIAL', valid: 2, created: 1, repeated: 1, failed: 1 });
    const article = await prisma.article.findUniqueOrThrow({ where: { url: item.link } });
    await prisma.article.update({ where: { id: article.id }, data: { isPolitical: true, classificationStatus: 'COMPLETED' } });
    await prisma.articleBiasAnalysis.create({ data: { articleId: article.id, status: 'COMPLETED', ideologyLabel: 'CENTER' } });
    rss.mockResolvedValueOnce({ items: [item] });
    expect((await post({ ...sync, expectedVersion: (await row()).version }, randomUUID(), syncer)).body.data.status).toBe('COMPLETED');
    const repeated = await list();
    expect(repeated.history[0]).toMatchObject({ valid: 1, created: 0, repeated: 1, failed: 0 });
    expect(repeated.outlets.find((o: any) => o.id === outletId)).toMatchObject({
      sampleSize: 1, firstPublishedAt: item.isoDate, lastPublishedAt: item.isoDate,
    });
    rss.mockRejectedValueOnce(Error('secret details'));
    const failure = await post({ ...sync, expectedVersion: (await row()).version }, randomUUID(), syncer);
    expect(failure.body.data.status).toBe('FAILED');
    const result = await list();
    expect(result.history[0]).toMatchObject({ error: 'RSS_UNAVAILABLE', valid: null, failed: null });
    expect(JSON.stringify(result)).not.toContain('secret details');
    const pause = { ...feed, id: first.id, active: false, expectedVersion: first.version };
    expect((await post(pause)).body.error.code).toBe('VERSION_CONFLICT');
    expect((await post({ ...pause, expectedVersion: (await row()).version })).body.data.status).toBe('COMPLETED');
    expect((await post({ ...sync, expectedVersion: (await row()).version }, randomUUID(), syncer)).body.error.code).toBe('FEED_PAUSED');
    expect(rss).toHaveBeenCalledTimes(3);
    expect(await prisma.article.count({ where: { id: article.id, feedId: first.id } })).toBe(1);
  });
});
