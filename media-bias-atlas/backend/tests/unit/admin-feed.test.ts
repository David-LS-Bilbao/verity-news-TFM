import express from 'express';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFeedRoutes } from '../../src/infrastructure/http/routes/admin-feed.routes';
import { createAdminOperationLimits } from '../../src/infrastructure/http/middleware/admin-operation-limits';
import { collectFeedItems } from '../../src/application/use-cases/feeds/collect-feed-items';
import { feedView } from '../../src/infrastructure/admin/feed-view';
import { checkFeedSpace } from '../../src/infrastructure/admin/feed-runtime';

vi.mock('../../src/infrastructure/auth/firebase-admin', () => ({ getAdminAuth: () => ({
  verifyIdToken: async (uid: string) => ({ uid, admin: uid !== 'reader', adminCapabilities: [uid] }),
  getUser: async (uid: string) => ({ uid, disabled: false, customClaims: { admin: true, adminCapabilities: [uid] } }),
}) }));
const outletId = randomUUID(), id = randomUUID();
const endpoint = '/api/admin/feed-management';
const reason = 'Revisar el catálogo RSS';
const feed = { id: null, action: 'feed', reason, outletId, expectedVersion: null, active: true, url: 'https://rss.example.org/feed', category: null };
const sync = { id, action: 'sync', expectedVersion: 'a'.repeat(64), reason };
function setup() {
  const app = express();
  app.use(express.json());
  const list = vi.fn(async () => ({ partial: false, data: { feeds: [], outlets: [], countries: [], history: [], audit: [] } }));
  const execute = vi.fn(async (actorUid: string) => ({ actorUid, id: randomUUID(), status: 'COMPLETED', target: id, internal: 'not-returned' }));
  app.use('/api/admin', createFeedRoutes(createAdminOperationLimits(), { list, execute } as any));
  const post = (body: object, token = 'mba.write', key: string = randomUUID()) => request(app).post(endpoint)
    .set('Authorization', 'Bearer ' + token).set('Idempotency-Key', key).send(body);
  return { app, list, execute, post };
}

afterEach(() => vi.unstubAllEnvs());
describe('MBA feed management perimeter', () => {
  it('authenticates before read and keeps reads free of effects', async () => {
    const { app, list, execute } = setup();
    expect((await request(app).get(endpoint)).status).toBe(401);
    expect((await request(app).get(endpoint).set('Authorization','Bearer reader')).status).toBe(403);
    expect((await request(app).get(endpoint + '?sync=1').set('Authorization','Bearer admin')).status).toBe(400);
    expect(list).not.toHaveBeenCalled();
    const res = await request(app).get(endpoint).set('Authorization','Bearer admin');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.meta.schemaVersion).toBe('verity-admin/v1');
    expect(list).toHaveBeenCalledOnce();
    expect(execute).not.toHaveBeenCalled();
  });
  it('uses the specific capability, takes actor only from Firebase and projects the operation', async () => {
    const { app, execute, post } = setup();
    expect((await request(app).post(endpoint).send(feed)).status).toBe(401);
    expect((await post(feed, 'admin')).status).toBe(403);
    expect((await post(feed, 'sources.sync')).status).toBe(403);
    expect((await post(sync)).status).toBe(403);
    expect(execute).not.toHaveBeenCalled();
    const key = randomUUID();
    const res = await post(sync, 'sources.sync', key);
    expect(res.body.data).toEqual({ actorUid: 'sources.sync', id: expect.any(String), status: 'COMPLETED' });
    expect(execute).toHaveBeenCalledWith('sources.sync', key, sync);
    expect((await post(feed)).status).toBe(200);
  });
  it.each([
    { ...feed, actorUid: 'untrusted' }, { ...feed, id }, { ...feed, reason: 'short' },
    { ...feed, url: 'http://127.0.0.1/' }, { ...feed, url: 'https://example.net/?token=hidden' },
    { ...feed, url: 'http://rss.example.org:8080/' }, { ...feed, url: 'file:///local' },
    { ...feed, active: 'false' }, { ...feed, category: 'x'.repeat(81) }, { ...feed, action: 'delete' },
    { ...sync, url: feed.url }, { ...sync, id: null },
  ])('refuses malformed, unsafe and tampered commands before I/O %#', async data => {
    const { post, execute } = setup();
    expect((await post(data, data.action === 'sync' ? 'sources.sync' : 'mba.write')).status).toBe(400);
    expect(execute).not.toHaveBeenCalled();
  });
  it('rejects invalid keys and sanitizes unexpected failures', async () => {
    const { post, execute } = setup();
    expect((await post(feed, 'mba.write', 'not-an-identifier')).status).toBe(400);
    execute.mockRejectedValueOnce(Error('unsafe details'));
    const res = await post(feed);
    expect(res.status).toBe(503);
    expect(res.text).not.toContain('unsafe details');
  });
  it('filters invalid dates and dangerous links and processes at most 100 metadata items', () => {
    const item = { title: 'News', link: 'https://example.org/article#section', pubDate: '2026-11-13' };
    const result = collectFeedItems(id, { items: [
      { ...item, link: 'javascript:foo' }, { ...item, pubDate: undefined }, { ...item, link: 'https://name:secret@example.org' },
      ...Array(200).fill(item),
    ] });
    expect(result).toMatchObject({ fetched: 100, invalid: 3 });
    expect(result.articles).toHaveLength(97);
    expect(result.articles[0].url).toBe('https://example.org/article');
  });
  it('redacts legacy addresses containing credentials, ties versions to changes', () => {
    const row = { id, outletId, url: 'http://name:secret@example.net/', category: null, isActive: true,
      createdAt: new Date(), updatedAt: new Date(), lastCheckedAt: null };
    expect(feedView(row).url).toBe('');
    expect(feedView(row).version).not.toBe(feedView({ ...row, isActive: false }).version);
  });
  it('fails closed without local measurements', () => {
    vi.stubEnv('VERITY_LOCAL_PERSISTENT', 'true');
    vi.stubEnv('LOCALAPPDATA', '');
    expect(() => checkFeedSpace()).toThrow('LOCAL_STORAGE_BLOCKED');
  });
});
