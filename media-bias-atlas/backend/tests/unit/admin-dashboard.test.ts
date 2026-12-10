import { describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { ReadMbaAdminOverview, MBA_ADMIN_METRIC_KEYS } from '../../src/application/admin/read-admin-overview';
import { PrismaMbaAdminOverviewReader, mbaAdminEnvironment, type MbaAdminOverviewDatabase } from '../../src/infrastructure/admin/prisma-admin-overview-reader';
import { createAdminDashboardRoutes } from '../../src/infrastructure/http/routes/admin-dashboard.routes';

vi.mock('../../src/infrastructure/logger/logger', () => ({ createModuleLogger: () => ({ info: vi.fn() }) }));
const time = new Date('2026-12-10T12:00:00.000Z');
function fixture(options: { tokenAdmin?: unknown; accountAdmin?: unknown; disabled?: boolean; uid?: string; failure?: string } = {}) {
  const readMetric = vi.fn(async () => 0);
  const identity = {
    verifyIdToken: vi.fn(async () => {
      if (options.failure) throw Object.assign(new Error('private identity provider error'), { code: options.failure });
      return { uid: 'owned-fixture-admin', admin: options.tokenAdmin ?? true };
    }),
    getUser: vi.fn(async () => ({ uid: options.uid ?? 'owned-fixture-admin', disabled: options.disabled ?? false,
      customClaims: { admin: options.accountAdmin ?? true } })),
  };
  const app = express();
  app.use('/api/admin', createAdminDashboardRoutes({ reader: { readMetric }, getIdentity: () => identity, environment: 'local', now: () => time }));
  return { app, identity, readMetric };
}

describe('MBA administrative overview authorization before data access', () => {
  it('denies anonymous and malformed credentials without identity or database access', async () => {
    const f = fixture();
    for (const header of [undefined, 'not-bearer', 'Bearer a b']) {
      const call = request(f.app).get('/api/admin/overview');
      if (header) call.set('Authorization', header);
      const result = await call;
      expect(result.status).toBe(401); expect(result.headers['cache-control']).toBe('no-store');
    }
    expect(f.identity.verifyIdToken).not.toHaveBeenCalled(); expect(f.readMetric).not.toHaveBeenCalled();
  });
  it.each([{ tokenAdmin: false }, { accountAdmin: false }, { tokenAdmin: 'true' }, { accountAdmin: 1 }])('denies readers, stale roles and nonboolean claims: %j', async (options) => {
    const f = fixture(options), result = await request(f.app).get('/api/admin/overview').set('Authorization', 'Bearer owned-token');
    expect(result.status).toBe(403); expect(f.readMetric).not.toHaveBeenCalled();
    expect(f.identity.verifyIdToken).toHaveBeenCalledWith('owned-token', true);
  });
  it.each([{ disabled: true }, { uid: 'different-account' }])('denies a disabled or inconsistent account: %j', async (options) => {
    const f = fixture(options), result = await request(f.app).get('/api/admin/overview').set('Authorization', 'Bearer owned-token');
    expect(result.status).toBe(401); expect(f.readMetric).not.toHaveBeenCalled();
  });
  it.each([['auth/id-token-revoked', 401], ['auth/id-token-expired', 401], ['auth/user-not-found', 401], ['provider-unavailable', 503]])('fails closed for %s before reading data', async (failure, status) => {
    const f = fixture({ failure }), result = await request(f.app).get('/api/admin/overview').set('Authorization', 'Bearer owned-token');
    expect(result.status).toBe(status); expect(f.readMetric).not.toHaveBeenCalled();
    expect(JSON.stringify(result.body)).not.toContain('private identity provider error');
  });
  it('rechecks the current role on every request rather than retaining previous permission', async () => {
    const f = fixture();
    expect((await request(f.app).get('/api/admin/overview').set('Authorization', 'Bearer owned-token')).status).toBe(200);
    f.readMetric.mockClear(); f.identity.getUser.mockResolvedValueOnce({ uid: 'owned-fixture-admin', disabled: false, customClaims: { admin: false } });
    expect((await request(f.app).get('/api/admin/overview').set('Authorization', 'Bearer owned-token')).status).toBe(403);
    expect(f.readMetric).not.toHaveBeenCalled(); expect(f.identity.getUser).toHaveBeenCalledTimes(2);
  });
  it('rejects unsupported query filters after authorization and before reads', async () => {
    const f = fixture(), result = await request(f.app).get('/api/admin/overview?from=2026-01-01').set('Authorization', 'Bearer owned-token');
    expect(result.status).toBe(400); expect(f.readMetric).not.toHaveBeenCalled();
  });
  it('returns a current aggregate only and does not expose a mutation route', async () => {
    const f = fixture(), result = await request(f.app).get('/api/admin/overview').set('Authorization', 'Bearer owned-token');
    expect(result.status).toBe(200); expect(result.headers['cache-control']).toBe('no-store');
    expect(result.body.meta).toMatchObject({ schemaVersion: 'verity-admin/v1', partial: false,
      period: { from: null, to: null, timezone: 'UTC' } });
    expect(result.body.data.module).toBe('mba'); expect(result.body.data.environment).toBe('local');
    expect(f.readMetric.mock.calls.map(args => args[0])).toEqual(MBA_ADMIN_METRIC_KEYS);
    f.readMetric.mockClear(); expect((await request(f.app).post('/api/admin/overview').set('Authorization', 'Bearer owned-token')).status).toBe(404);
    expect(f.readMetric).not.toHaveBeenCalled();
  });
});

describe('MBA administrative metric provenance and unavailable values', () => {
  it('reports a known zero with provenance instead of treating it as missing', async () => {
    const result = await new ReadMbaAdminOverview({ readMetric: async () => 0 }, 'local', () => time).execute();
    expect(result.data.metrics.articles).toEqual({ value: 0, unit: 'count', state: 'available', source: 'mba.database', asOf: time.toISOString() });
    expect(result.data.metrics.databaseBytes.unit).toBe('bytes');
    expect(result.meta.sources).toEqual([{ key: 'mba', state: 'available', asOf: time.toISOString() }]);
  });
  it('keeps successful metrics when one query fails without leaking its private cause', async () => {
    const result = await new ReadMbaAdminOverview({ readMetric: async key => {
      if (key === 'articles') throw new Error('password=private database host'); return 3;
    } }, 'staging', () => time).execute();
    expect(result.meta.partial).toBe(true); expect(result.meta.sources[0].state).toBe('available');
    expect(result.data.metrics.articles).toEqual({ value: null, unit: 'count', state: 'unavailable', source: 'mba.database', asOf: null });
    expect(result.data.metrics.outlets.value).toBe(3); expect(JSON.stringify(result)).not.toMatch(/password|private database/);
  });
  it('marks the entire database source unavailable if no measurement succeeds', async () => {
    const result = await new ReadMbaAdminOverview({ readMetric: async () => { throw new Error('private'); } }, 'unknown', () => time).execute();
    expect(result.meta.partial).toBe(true); expect(result.meta.sources).toEqual([{ key: 'mba', state: 'unavailable', asOf: null }]);
    expect(Object.values(result.data.metrics).every(metric => metric.value === null && metric.asOf === null)).toBe(true);
  });
  it.each([-1, 0.1, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])('rejects an invalid aggregate %s', async value => {
    const result = await new ReadMbaAdminOverview({ readMetric: async () => value }, 'unknown', () => time).execute();
    expect(result.meta.partial).toBe(true); expect(result.data.metrics.articles.value).toBeNull();
  });
});

describe('MBA overview Prisma adapter', () => {
  function database(size = '1234') {
    return { country: { count: vi.fn(async () => 1) }, outlet: { count: vi.fn(async () => 2) },
      rssFeed: { count: vi.fn(async () => 3) }, article: { count: vi.fn(async () => 4) },
      articleBiasAnalysis: { count: vi.fn(async () => 5) }, $queryRaw: vi.fn(async () => [{ bytes: size }]) };
  }
  it('only performs enumerated counts and a fixed database-size SELECT', async () => {
    const db = database(), adapter = new PrismaMbaAdminOverviewReader(db as unknown as MbaAdminOverviewDatabase);
    const values = await Promise.all(MBA_ADMIN_METRIC_KEYS.map(key => adapter.readMetric(key)));
    expect(values).toEqual([1, 2, 3, 3, 4, 5, 5, 1234]);
    expect(db.rssFeed.count.mock.calls).toEqual([[], [{ where: { isActive: true } }]]);
    expect(db.articleBiasAnalysis.count.mock.calls).toEqual([[{ where: { status: 'COMPLETED' } }], [{ where: { status: 'PENDING' } }]]);
    expect(db.$queryRaw.mock.calls[0][0].join('')).toBe('SELECT pg_database_size(current_database())::text AS bytes');
    expect(db.$queryRaw.mock.calls[0]).toHaveLength(1);
  });
  it.each(['-1', 'Infinity', '1.2', '9007199254740992', 'private db failure'])('does not publish an invalid database byte count %s', async bytes => {
    const adapter = new PrismaMbaAdminOverviewReader(database(bytes) as unknown as MbaAdminOverviewDatabase);
    await expect(adapter.readMetric('databaseBytes')).rejects.toThrow('Database size unavailable');
  });
  it('does not expose project identifiers, private environment values or arbitrary config', () => {
    expect(mbaAdminEnvironment({ VERITY_LOCAL_PERSISTENT: 'true', FIREBASE_PROJECT_ID: 'verity-news-staging-768c7' })).toBe('local');
    expect(mbaAdminEnvironment({ NODE_ENV: 'production', FIREBASE_PROJECT_ID: 'verity-news-staging-768c7' })).toBe('staging');
    expect(mbaAdminEnvironment({ NODE_ENV: 'production', FIREBASE_PROJECT_ID: 'product' })).toBe('production');
    expect(mbaAdminEnvironment({ NODE_ENV: 'test', FIREBASE_PRIVATE_KEY: 'must-not-return' })).toBe('unknown');
  });
});
