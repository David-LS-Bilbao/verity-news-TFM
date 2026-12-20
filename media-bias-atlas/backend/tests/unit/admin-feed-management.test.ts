import type { PrismaClient, RssFeed, Outlet } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { MbaFeedManagement } from '../../src/infrastructure/admin/feed-management';
import { feedView, outletView } from '../../src/infrastructure/admin/feed-view';
import type { FeedCommand } from '../../src/application/admin/feed-command';

const date = new Date('2026-01-03T08:00:00Z');
const outlet: Outlet = {
  id: randomUUID(), countryId: randomUUID(), name: 'Diario', description: null,
  websiteUrl: null, createdAt: date, updatedAt: date,
};
const feed: RssFeed = {
  id: randomUUID(), outletId: outlet.id, url: 'https://news.example.org/feed',
  category: 'portada', isActive: true, lastCheckedAt: null, createdAt: date, updatedAt: date,
};
const reason = 'Revisar el catálogo local';
const sync = (row = feed) => ({ action: 'sync' as const, id: row.id, expectedVersion: feedView(row).version, reason });
const newFeed = { action: 'feed' as const, id: null, expectedVersion: null, reason,
  url: feed.url, outletId: outlet.id, active: true, category: feed.category };
const newOutlet = { action: 'outlet' as const, id: null, expectedVersion: null, reason,
  name: outlet.name, countryId: outlet.countryId, websiteUrl: null };
const article = { title: 'Portada', link: 'https://news.example.org/item', isoDate: date.toISOString() };

// Simulate transaction boundaries and database responses. Real SQL is covered in admin-feeds.spec.ts.
function setup(row = feed) {
  const rssFeed = {
    findUnique: vi.fn().mockResolvedValue(row), findFirst: vi.fn().mockResolvedValue(null),
    count: vi.fn().mockResolvedValue(1), create: vi.fn(), update: vi.fn(),
    findUniqueOrThrow: vi.fn(async () => ({ ...row, ...rssFeed.update.mock.calls.at(-1)?.[0].data })),
    findMany: vi.fn().mockResolvedValue([row]),
  };
  const db = {
    rssFeed,
    country: { count: vi.fn().mockResolvedValue(1), findMany: vi.fn().mockResolvedValue([]) },
    outlet: {
      findUnique: vi.fn().mockResolvedValue(outlet), findFirst: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(1), create: vi.fn(), update: vi.fn(),
      findUniqueOrThrow: vi.fn().mockResolvedValue(outlet), findMany: vi.fn().mockResolvedValue([outlet]),
    },
    article: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
    $executeRaw: vi.fn().mockResolvedValue(1),
    $queryRaw: vi.fn().mockResolvedValueOnce([{ acquired: true }]).mockResolvedValueOnce([])
      .mockResolvedValueOnce([]).mockImplementation(async (_sql, status, _state, _error, _valid, _created, _repeated, _failed, id) =>
        [{ id, status, actorUid: 'operator', target: row.id }]),
    $transaction: vi.fn(async task => Array.isArray(task) ? Promise.all(task) : task(db)),
  };
  const read = vi.fn().mockResolvedValue({ items: [article] });
  const api = new MbaFeedManagement(db as unknown as PrismaClient, read);
  const execute = (input: FeedCommand = sync(row), key = randomUUID()) => api.execute('operator', key, input);
  return { db, api, execute, read };
}

describe('MBA feed admission and audit', () => {
  it.each([
    ['contended lock', [{ acquired: false }], [], [], 'OPERATION_IN_PROGRESS'],
    ['pending operation', [{ acquired: true }], [], [{ id: 'pending' }], 'OPERATION_IN_PROGRESS'],
    ['different request', [{ acquired: true }], [{ fingerprint: 'other' }], [], 'IDEMPOTENCY_CONFLICT'],
  ] as const)('rejects %s before recording or reading', async (_label, lock, existing, pending, code) => {
    const { db, execute, read } = setup();
    db.$queryRaw.mockReset().mockResolvedValueOnce(lock).mockResolvedValueOnce(existing).mockResolvedValueOnce(pending);
    await expect(execute()).rejects.toMatchObject({ status: 409, code });
    expect(db.$executeRaw).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
  });

  it('replays a confirmed request without another download, insert or private fingerprint', async () => {
    const { db, execute, read } = setup();
    const key = randomUUID();
    const result = await execute(sync(), key);
    const fingerprint = db.$executeRaw.mock.calls[0][4];
    db.$queryRaw.mockResolvedValueOnce([{ acquired: true }]).mockResolvedValueOnce([{ ...result, fingerprint }]);
    await expect(execute(sync(), key)).resolves.toEqual(result);
    expect(read).toHaveBeenCalledTimes(1);
    expect(db.article.createMany).toHaveBeenCalledTimes(1);
    expect(db.$executeRaw).toHaveBeenCalledTimes(1);
  });

  it('does not send an RSS request without a durable intent', async () => {
    const { db, execute, read } = setup();
    db.$executeRaw.mockResolvedValueOnce(0);
    await expect(execute()).rejects.toMatchObject({ code: 'AUDIT_UNAVAILABLE' });
    expect(read).not.toHaveBeenCalled();
  });

  it.each([
    [{ ...feed, isActive: false }, 'FEED_PAUSED'],
    [{ ...feed, url: 'https://user:pass@example.org/feed' }, 'VALIDATION_ERROR'],
  ] as const)('blocks paused or unsafe stored feeds (%#)', async (row, code) => {
    const { execute, read, db } = setup(row);
    await expect(execute()).rejects.toMatchObject({ code });
    expect(db.$executeRaw).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
  });

  it('checks revisions twice, including after a fetch', async () => {
    const { db, execute, read } = setup();
    await expect(execute({ ...sync(), expectedVersion: '0'.repeat(64) })).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
    expect(read).not.toHaveBeenCalled();
    const changed = setup();
    changed.db.rssFeed.findUnique.mockResolvedValueOnce(feed).mockResolvedValueOnce({ ...feed, isActive: false });
    await expect(changed.execute()).resolves.toMatchObject({ status: 'FAILED' });
    expect(changed.read).toHaveBeenCalledOnce();
    expect(changed.db.article.createMany).not.toHaveBeenCalled();
    expect(db.$executeRaw).not.toHaveBeenCalled();
  });

  it('refuses reparenting, missing records, duplicates and over-limit creations', async () => {
    const edit = { ...newFeed, id: feed.id, expectedVersion: feedView(feed).version };
    const checks: Array<[FeedCommand, (db: ReturnType<typeof setup>['db']) => void, string]> = [
      [{ ...edit, outletId: randomUUID() }, () => {}, 'VALIDATION_ERROR'],
      [sync(), db => db.rssFeed.findUnique.mockResolvedValue(null), 'NOT_FOUND'],
      [newFeed, db => db.outlet.count.mockResolvedValue(0), 'NOT_FOUND'],
      [newOutlet, db => db.country.count.mockResolvedValue(0), 'NOT_FOUND'],
      [newFeed, db => db.rssFeed.findFirst.mockResolvedValue(feed), 'DUPLICATE_FEED'],
      [newOutlet, db => db.outlet.findFirst.mockResolvedValue(outlet), 'DUPLICATE_OUTLET'],
      [newFeed, db => db.rssFeed.count.mockResolvedValue(1000), 'CATALOG_LIMIT'],
      [newOutlet, db => db.outlet.count.mockResolvedValue(500), 'CATALOG_LIMIT'],
    ];
    for (const [command, change, code] of checks) {
      const { db, execute, read } = setup();
      change(db);
      await expect(execute(command)).rejects.toMatchObject({ code });
      expect(db.$executeRaw).not.toHaveBeenCalled();
      expect(read).not.toHaveBeenCalled();
    }
  });

  it('creates and edits catalog records without fetching articles', async () => {
    for (const command of [newOutlet, newFeed,
      { ...newOutlet, id: outlet.id, expectedVersion: outletView(outlet).version },
      { ...newFeed, id: feed.id, expectedVersion: feedView(feed).version }]) {
      const { db, execute, read } = setup();
      await expect(execute(command)).resolves.toMatchObject({ status: 'COMPLETED' });
      const repo = command.action === 'outlet' ? db.outlet : db.rssFeed;
      expect(command.id ? repo.update : repo.create).toHaveBeenCalledOnce();
      expect(repo.findUniqueOrThrow).toHaveBeenCalledOnce();
      expect(read).not.toHaveBeenCalled();
    }
  });

  it('fails mismatched readback and does not present an uncertain result as success', async () => {
    const { db, execute } = setup();
    db.outlet.findUniqueOrThrow.mockResolvedValueOnce({ ...outlet, countryId: randomUUID() });
    await expect(execute(newOutlet)).resolves.toMatchObject({ status: 'FAILED' });
    const lost = setup();
    lost.read.mockRejectedValueOnce(Error('unavailable'));
    lost.db.$queryRaw.mockResolvedValue([]);
    await expect(lost.execute()).rejects.toMatchObject({ code: 'AUDIT_UNAVAILABLE' });
    expect(lost.read).toHaveBeenCalledOnce();
  });

  it('records a sanitized download failure without modifying stored articles', async () => {
    const { db, read, execute } = setup();
    read.mockRejectedValueOnce(Error('private provider details'));
    const result = await execute();
    expect(result.status).toBe('FAILED');
    expect(db.$queryRaw.mock.calls.at(-1)?.[3]).toBe('RSS_UNAVAILABLE');
    expect(JSON.stringify(result)).not.toContain('private');
    expect(db.article.createMany).not.toHaveBeenCalled();
    expect(db.rssFeed.update).not.toHaveBeenCalled();
  });

  it.each([
    [[article, article, {}], 'PARTIAL', [2, 1, 1, 1]],
    [[{}], 'FAILED', [0, 0, 0, 1]],
    [[], 'COMPLETED', [0, 0, 0, 0]],
  ] as const)('distinguishes partial, invalid and empty feeds (%#)', async (items, status, counts) => {
    const { db, read, execute } = setup();
    read.mockResolvedValue({ items });
    await expect(execute()).resolves.toMatchObject({ status });
    expect(db.$queryRaw.mock.calls.at(-1)?.slice(4, 8)).toEqual(counts);
    expect(db.article.createMany).toHaveBeenCalledTimes(counts[0] ? 1 : 0);
    expect(db.rssFeed.update).toHaveBeenCalledOnce();
  });

  it('redacts private URLs and differentiates outlets with and without observed samples', async () => {
    const { db, api, read } = setup({ ...feed, url: 'https://user:pass@example.org/rss' });
    db.outlet.findMany.mockResolvedValue([outlet, { ...outlet, id: randomUUID(), websiteUrl: 'https://user:pass@example.org' }]);
    db.$queryRaw.mockReset().mockResolvedValueOnce([{ outletId: outlet.id, sampleSize: 5, firstPublishedAt: date, lastPublishedAt: date }])
      .mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    const result = await api.list();
    expect(result.partial).toBe(true);
    expect(result.data.outlets[0]).toMatchObject({ sampleSize: 5, firstPublishedAt: date });
    expect(result.data.outlets[1]).toMatchObject({ sampleSize: 0, firstPublishedAt: null, websiteUrl: null });
    expect(result.data.feeds[0].url).toBe('');
    expect(JSON.stringify(result)).not.toContain('user:pass');
    expect(read).not.toHaveBeenCalled();
  });
});
