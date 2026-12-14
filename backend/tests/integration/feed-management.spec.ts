import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import guard from '../../../tests/harness/database-guard.cjs';
import { FeedStore } from '../../src/infrastructure/admin/feeds.store';
import { ManagedRssWorker } from '../../src/infrastructure/admin/managed-rss.worker';
import { createFeedRoutes } from '../../src/infrastructure/http/routes/feed-management.routes';
import { createRequireAdministrator } from '../../src/infrastructure/http/middleware/admin-auth.middleware';
import type { Feed } from '../../src/application/admin/feed-management';

const connectionString = guard.requireIntegrationDatabase({ module: 'verity', env: process.env });
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
const uid = 'rss-owner-' + randomUUID();
const endpoint = '/api/admin/feed-management';
const reason = 'Comprobar el catálogo temporal';
const url = 'https://rss.example.org/' + randomUUID();
const articleUrl = url + '/article';
const title = 'Titular de muestra';
const item = { title, url: articleUrl, source: { name: 'Diario', id: 'muestra' }, author: null, description: 'no guardar',
  content: 'no guardar', urlToImage: null, publishedAt: '2026-11-20T08:00:00Z' };
const download = vi.fn(async (_url: string) => [item, item]);
const worker = new ManagedRssWorker(db, async () => {}, { fetchSingleFeed: download }, { enrich: async rows => rows });
const dispatch = vi.fn((id: string) => worker.sync(id));
const store = new FeedStore(db, dispatch);
const app = express();
app.use(express.json());
app.use(endpoint, createFeedRoutes(store, createRequireAdministrator({
  verifyIdToken: async () => ({ uid, admin: true, owner: true }),
  getUser: async () => ({ uid, disabled: false, customClaims: { admin: true, owner: true } }),
})));
const get = () => request(app).get(endpoint).set('Authorization', 'Bearer test');
const write = (payload: object, key = randomUUID()) => request(app).post(endpoint)
  .set('Authorization', 'Bearer test').set('Idempotency-Key', key).send(payload);
const feed = { action: 'feed', name: 'Diario', category: 'general', url, active: true, id: null, expectedVersion: null, reason };
let id: string;
beforeAll(async () => {
  const identity = await db.$queryRaw<Array<{ db: string; owner: string }>>`SELECT current_database() db, current_user owner`;
  expect(identity).toEqual([{ db: 'verity_news_integration_test', owner: 'verity_integration' }]);
  const key = randomUUID();
  const first = await write(feed, key);
  expect(first.status).toBe(200);
  expect((await write(feed, key)).body.data).toEqual(first.body.data);
  expect((await write({ ...feed, name: 'Otro' }, key)).status).toBe(409);
  const state = (await get()).body.data;
  id = state.feeds.find((v: Feed) => v.url === url).id;
  expect(state.audit.filter((a: {actorUid: string}) => a.actorUid === uid)).toHaveLength(1);
  expect(download).not.toHaveBeenCalled();
});
afterAll(async () => {
  try {
    await db.$executeRaw`DELETE FROM rss_feed_attempts WHERE operation_id IN
      (SELECT id FROM rss_feed_operations WHERE actor_uid=${uid})`;
    await db.$executeRaw`DELETE FROM rss_feed_operations WHERE actor_uid=${uid}`;
    await db.$executeRaw`DELETE FROM rss_feed_overrides WHERE url=${url}`;
    await db.article.deleteMany({ where: { url: articleUrl } });
  } finally { await db.$disconnect(); }
});

describe('Verity D with real disposable PG and no network', () => {
  it('audits exactly one dispatch and counts only inserted URLs, preserving private fields across syncs', async () => {
    const key = randomUUID();
    const sync = { action: 'sync', id, expectedVersion: '1', reason };
    const first = await write(sync, key);
    expect(first.body.data).toMatchObject({ status: 'COMPLETED', actorUid: uid });
    expect((await write(sync, key)).body.data).toEqual(first.body.data);
    expect(dispatch).toHaveBeenCalledOnce();
    expect(download).toHaveBeenCalledOnce();
    expect(download.mock.calls[0][0]).toBe(url);
    const state = (await get()).body.data;
    expect(state.history[0]).toMatchObject({ feedId: id, feedVersion: '1', runId: first.body.data.id,
      operationId: first.body.data.id, status: 'COMPLETED', valid: 2, created: 1, repeated: 1, failed: 0 });
    const row = await db.article.findUniqueOrThrow({ where: { url: articleUrl } });
    expect(row).toMatchObject({ content: null, description: null });
    const protectedFields = { content: 'cuerpo extraído', analysis: 'resultado guardado', accessStatus: 'PAYWALLED' as const,
      isFavorite: true, analysisBlocked: true, urlToImage: 'https://rss.example.org/recovered.jpg' };
    await db.article.update({ where: { id: row.id }, data: protectedFields });
    expect((await write(sync)).body.data.status).toBe('COMPLETED');
    expect((await get()).body.data.history[0]).toMatchObject({ created: 0, repeated: 2 });
    expect(await db.article.findUniqueOrThrow({ where: { id: row.id }, include: { categoryMemberships: true } }))
      .toMatchObject({ ...protectedFields, categoryMemberships: [{ category: 'general' }] });
  });

  it('records a failed source without leaking a private exception or inventing counts', async () => {
    download.mockRejectedValueOnce(Error('private fixture value'));
    expect((await write({ action: 'sync', id, expectedVersion: '1', reason })).body.data.status).toBe('FAILED');
    const state = (await get()).body.data;
    expect(state.history[0]).toMatchObject({ feedId: id, status: 'FAILED', created: null, error: 'RSS_UNAVAILABLE' });
    expect(JSON.stringify(state)).not.toContain('private fixture');
  });

  it('blocks stale edits, paused syncs and double booking while preserving identity', async () => {
    const versioned = { ...feed, id, expectedVersion: '1', active: false };
    const writes = await Promise.all([store.write(uid, randomUUID(), { ...versioned, action: 'feed' }).then(() => 200).catch(e => e.status),
      store.write(uid, randomUUID(), { ...versioned, action: 'feed' }).then(() => 200).catch(e => e.status)]);
    expect(writes.sort()).toEqual([200, 409]);
    expect((await write({ action: 'sync', id, expectedVersion: '2', reason })).status).toBe(409);
    expect((await get()).body.data.feeds.find((f: Feed) => f.id === id)).toMatchObject({ version: '2', active: false });
  });

  it('applies pauses and a revised URL in scheduled category runs with no network', async () => {
    const run = randomUUID(), changed = url + '/corrected';
    const calls: string[] = [];
    const reader = new ManagedRssWorker(db, async () => {}, {
      fetchSingleFeed: async address => { calls.push(address); return []; },
    }, { enrich: async rows => rows });
    try {
      await reader.category('general', 50, run);
      expect(calls.length).toBeGreaterThan(0);
      expect(calls).not.toContain(url);
      await store.write(uid, randomUUID(), { ...feed, action: 'feed', id, expectedVersion: '2', url: changed });
      calls.length = 0;
      await reader.category('general', 50, run);
      expect(calls.filter(address => address === changed)).toHaveLength(1);
      expect(calls).not.toContain(url);
    } finally {
      await db.$executeRaw`DELETE FROM rss_feed_attempts WHERE run_id=${run}::uuid`;
      await db.$executeRaw`DELETE FROM rss_feed_overrides WHERE id=${id} AND url=${changed}`;
    }
  });
});
