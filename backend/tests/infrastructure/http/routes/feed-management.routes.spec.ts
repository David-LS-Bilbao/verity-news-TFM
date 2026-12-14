import { randomUUID } from 'node:crypto';
import { describe, it, expect, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createFeedRoutes, feedAction } from '../../../../src/infrastructure/http/routes/feed-management.routes';
import { createRequireAdministrator } from '../../../../src/infrastructure/http/middleware/admin-auth.middleware';
import { prepareFeed } from '../../../../src/application/admin/feed-management';

const id = 'a'.repeat(24);
const stored = { id, version: '0', category: 'general', name: 'Diario', url: 'https://diario.example.org/rss', active: true };
const reason = 'Revisar el catálogo RSS';
const sync = { id, expectedVersion: '0', action: 'sync' as const, reason };
const edit = { id, expectedVersion: '0', action: 'feed' as const, reason, name: stored.name, active: false, category: 'general', url: stored.url };
const path = '/api/admin/feed-management';
function fixture(signed: string[], current = signed, admin = true) {
  const uid = randomUUID();
  const identity = createRequireAdministrator({
    verifyIdToken: async () => ({ uid, admin, adminCapabilities: signed }),
    getUser: async () => ({ uid, disabled: false, customClaims: { admin, adminCapabilities: current } }),
  });
  const read = vi.fn(async () => ({ categories: ['general'], feeds: [stored], history: [], audit: [] }));
  const write = vi.fn(async () => ({ id: randomUUID(), status: 'COMPLETED' as const, actorUid: uid }));
  const app = express();
  app.use(express.json());
  app.use(path, createFeedRoutes({ read, write }, identity));
  const post = (body: object, key: string = randomUUID()) => request(app).post(path).set('Authorization', 'Bearer test')
    .set('Idempotency-Key', key).send(body);
  return { app, read, write, post, uid };
}

describe('D administrative feed boundary', () => {
  it('requires current signed administration before either read or write', async () => {
    const f = fixture(['sources.write'], ['sources.write'], false);
    expect((await request(f.app).get(path)).status).toBe(401);
    expect((await request(f.app).get(path).set('Authorization', 'Bearer test')).status).toBe(403);
    expect((await f.post(edit)).status).toBe(403);
    expect(f.read).not.toHaveBeenCalled();
    expect(f.write).not.toHaveBeenCalled();
  });

  it('read-only admins obtain private GETs without mutations or arbitrary query fields', async () => {
    const f = fixture([]);
    const result = await request(f.app).get(path).set('Authorization', 'Bearer test');
    expect(result.status).toBe(200);
    expect(result.headers['cache-control']).toBe('no-store');
    expect((await request(f.app).get(path + '?sync=1').set('Authorization', 'Bearer test')).status).toBe(400);
    expect((await f.post(sync)).status).toBe(403);
    expect(f.read).toHaveBeenCalledOnce();
    expect(f.write).not.toHaveBeenCalled();
  });

  it.each([
    { capability: 'sources.sync', allowed: sync, denied: edit },
    { capability: 'sources.write', allowed: edit, denied: sync },
  ])('enforces $capability independently with no actor input', async ({ capability, allowed, denied }) => {
    const f = fixture([capability]);
    const key = randomUUID();
    expect((await f.post(allowed, key)).status).toBe(200);
    expect(f.write).toHaveBeenCalledWith(f.uid, key, allowed);
    expect((await f.post(denied)).status).toBe(403);
    expect((await f.post({ ...allowed, actorUid: 'other' })).status).toBe(400);
    expect((await f.post(allowed, 'bad-id')).status).toBe(400);
    expect(f.write).toHaveBeenCalledOnce();
    expect((await fixture([capability], []).post(allowed)).status).toBe(403);
    expect((await fixture([], [capability]).post(allowed)).status).toBe(403);
  });

  it.each([
    { ...edit, url: 'http://localhost/rss' }, { ...edit, url: 'http://127.0.0.1/rss' },
    { ...edit, url: 'https://user:pass@news.example.org' }, { ...edit, url: 'https://example.org/rss?token=sample' },
    { ...edit, url: 'file:///local' }, { ...edit, category: 'unknown' }, { ...edit, reason: 'short' },
    { ...edit, id: null }, { ...edit, expectedVersion: null }, { ...edit, active: 'false' },
    { ...sync, url: stored.url }, { ...sync, id: null }, { ...sync, action: 'all' },
  ])('rejects unsafe or unbounded input %#', input => {
    expect(feedAction.safeParse(input).success).toBe(false);
  });

  it('enforces optimistic versions, scoped URL uniqueness, pauses and feed count bounds', () => {
    expect(prepareFeed([stored], edit, randomUUID).next).toEqual({ ...stored, version: '1', active: false });
    expect(() => prepareFeed([stored], { ...edit, expectedVersion: '1' }, randomUUID)).toThrow('VERSION_CONFLICT');
    expect(() => prepareFeed([{ ...stored, active: false }], sync, randomUUID)).toThrow('FEED_PAUSED');
    expect(() => prepareFeed([], sync, randomUUID)).toThrow('NOT_FOUND');
    const create = { ...edit, id: null, expectedVersion: null };
    expect(() => prepareFeed([stored], create, randomUUID)).toThrow('DUPLICATE_FEED');
    expect(prepareFeed([stored], { ...create, category: 'politica' }, () => 'new').next.id).toBe('new');
    const full = Array.from({ length: 16 }, (_, i) => ({ ...stored, id: String(i), url: stored.url + i }));
    expect(() => prepareFeed(full, create, randomUUID)).toThrow('CATALOG_LIMIT');
  });
});
