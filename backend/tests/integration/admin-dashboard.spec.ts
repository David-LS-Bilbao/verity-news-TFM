import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import request from 'supertest';
import guard from '../../../tests/harness/database-guard.cjs';
import { createServer } from '../../src/infrastructure/http/server';
import { addMockUser, clearMockData } from '../../src/infrastructure/external/firebase.admin.mock';

// A second guard runs before the dedicated inspection client. No existing/persistent URL is accepted.
const databaseUrl = guard.requireIntegrationDatabase({ module: 'verity', env: process.env });
const inspection = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
const app = createServer();
const suffix = randomUUID(), knownUid = 'adm-dashboard-known-'+suffix, missingProfileUid = 'adm-dashboard-unprofiled-'+suffix, articleId = randomUUID();
const createdAt = new Date('2026-01-02T03:04:05.000Z');

async function snapshot() {
  const tables = await inspection.$queryRaw<Array<{ tablename: string }>>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`;
  const rows: Array<{ table: string; count: string; hash: string }> = [];
  for (const { tablename } of tables) {
    // Table names come only from the guarded database catalog, never from an HTTP parameter.
    if (!/^[A-Za-z_][A-Za-z_0-9]*$/.test(tablename)) throw Error('Unsupported inspection identifier');
    const table = Prisma.raw('"'+tablename+'"');
    const result = await inspection.$queryRaw<Array<{ count: string; hash: string }>>(Prisma.sql`
      SELECT count(*)::text AS count,
        md5(coalesce(string_agg(md5(row_to_json(t)::text), '' ORDER BY md5(row_to_json(t)::text)), '')) AS hash
      FROM ${table} AS t`);
    rows.push({ table: tablename, ...result[0]! });
  }
  return rows;
}

beforeAll(async () => {
  // These are in-memory Firebase doubles and fixtures only in the explicitly disposable PostgreSQL.
  addMockUser(knownUid, { email: knownUid+'@example.invalid', displayName: 'Known application profile' });
  addMockUser(missingProfileUid, { email: missingProfileUid+'@example.invalid', displayName: 'No application profile' });
  await inspection.user.create({ data: { id: knownUid, email: knownUid+'@example.invalid', subscriptionPlan: 'PREMIUM',
    preferences: { entitlements: { deepAnalysis: true } }, createdAt } });
  await inspection.article.create({ data: { id: articleId, title: 'Dashboard read fixture', url: 'https://example.invalid/'+articleId,
    source: 'Disposable fixture', publishedAt: createdAt, urlToImage: 'https://example.invalid/'+articleId+'.jpg' } });
});
afterAll(async () => {
  await inspection.article.deleteMany({ where: { id: articleId } });
  await inspection.user.deleteMany({ where: { id: { in: [knownUid, missingProfileUid] } } });
  clearMockData();
  await inspection.$disconnect();
});

const adminGet = (route: string) => request(app).get('/api/admin'+route).set('Authorization','Bearer test-token-admin');

describe('administrative Verity reads with real disposable PostgreSQL and fixture identity', () => {
  it('returns current aggregates, catalog and policy without changing any public-table row', async () => {
    const before = await snapshot();
    const overview = await adminGet('/overview');
    expect(overview.status).toBe(200); expect(overview.headers['cache-control']).toBe('no-store');
    expect(overview.body.meta.partial).toBe(false); expect(overview.body.data.module).toBe('verity');
    expect(overview.body.meta.sources).toMatchObject([{ key:'verity',state:'available' }]);
    expect(overview.body.data.metrics.articles.value).toBe(await inspection.article.count());
    expect(overview.body.data.metrics.profiles.value).toBe(await inspection.user.count());
    expect(overview.body.data.metrics.databaseBytes.value).toBeGreaterThan(0);
    expect(overview.body.data.metrics.activeUsers).toMatchObject({ value:null,state:'not_instrumented' });
    expect(overview.body.data.metrics.firebaseIdentities).toMatchObject({ value:null,state:'not_instrumented' });
    const sources = await adminGet('/sources'), policies = await adminGet('/access-policies'), configuration = await adminGet('/configuration');
    expect(sources.status).toBe(200); expect(sources.body.data.historyAvailable).toBe(false);
    expect(sources.body.data.items.length).toBeGreaterThan(0); expect(sources.body.data.items.length).toBe(overview.body.data.metrics.rssReferences.value);
    expect(policies.status).toBe(200); expect(policies.body.data.plans).toEqual([
      { key:'FREE',monthlyAnalysisLimit:500,monthlyChatLimit:20,chatRequiresEntitlement:true },
      { key:'PREMIUM',monthlyAnalysisLimit:5000,monthlyChatLimit:200,chatRequiresEntitlement:true },
    ]);
    expect(configuration.status).toBe(200);expect(configuration.body.data.aiEnabled).toBe(false);
    expect(await snapshot()).toEqual(before);
  });
  it('paginates fixture directory identities and joins existing profiles without upserting a missing profile', async () => {
    const before = await snapshot();
    const response = await adminGet('/users?limit=1');
    expect(response.status).toBe(200); expect(response.body.data.items).toHaveLength(1);
    expect(response.body.data.order).toBe('firebase-pagination'); expect(response.body.data.nextCursor).toMatch(/^[A-Za-z0-9_-]+$/);
    const second = await adminGet('/users?limit=1&cursor='+encodeURIComponent(response.body.data.nextCursor));
    expect(second.status).toBe(200);expect(second.body.data.items[0].uid).not.toBe(response.body.data.items[0].uid);
    const known = await adminGet('/users/'+encodeURIComponent(knownUid));
    expect(known.status).toBe(200); expect(known.body.data.uid).toBe(knownUid);
    expect(known.body.data.profile).toEqual({ plan:'PREMIUM',deepAnalysis:true,createdAt:createdAt.toISOString() });
    const absent = await adminGet('/users/'+encodeURIComponent(missingProfileUid));
    expect(absent.status).toBe(200);expect(absent.body.data.profile).toBeNull();
    expect(await inspection.user.findUnique({ where: { id:missingProfileUid } })).toBeNull();
    expect(JSON.stringify(known.body)).not.toMatch(/passwordHash|passwordSalt|refreshToken|customClaims|usageStats|preferences/);
    expect(await snapshot()).toEqual(before);
  });
  it('denies ordinary/anonymous identities and malformed input without changing rows or creating administrative history', async () => {
    const before = await snapshot();
    for (const route of ['/overview','/users','/users/'+knownUid,'/sources','/access-policies','/configuration']) {
      expect((await request(app).get('/api/admin'+route)).status).toBe(401);
      expect((await request(app).get('/api/admin'+route).set('Authorization','Bearer test-token-generic')).status).toBe(403);
    }
    for (const route of ['/users?limit=101','/users?cursor=not-a-valid-cursor','/users?q=reader@example.invalid','/overview?from=2020-01-01'])
      expect((await adminGet(route)).status).toBe(400);
    expect(await snapshot()).toEqual(before);
  });
});
