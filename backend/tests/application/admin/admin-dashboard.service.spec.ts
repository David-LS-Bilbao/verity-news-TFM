import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminDashboardService } from '../../../src/application/admin/admin-dashboard.service';
import type { AdminConfiguration, AdminDirectory, AdminReadRepository, DirectoryUser } from '../../../src/application/admin/admin-dashboard.types';
const now = new Date('2026-12-10T12:00:00.000Z');
const user: DirectoryUser = { uid: 'user-fixture', email: 'reader@example.invalid', displayName: 'Reader', providers: ['google.com'], emailVerified: true, disabled: false, admin: false };
function fixture() {
  const repository = { countArticles: vi.fn(async () => 10), countArticlesWithImage: vi.fn(async () => 0), countAnalyzedArticles: vi.fn(async () => 2),
    countProfiles: vi.fn(async () => 3), countPendingEmbeddingJobs: vi.fn(async () => 0), databaseBytes: vi.fn(async () => 1048576),
    profilesByIds: vi.fn(async () => [{ id: user.uid, plan: 'FREE' as const, deepAnalysis: false, createdAt: now.toISOString() }]) } satisfies AdminReadRepository;
  const directory = { list: vi.fn(async () => ({ users: [user], pageToken: 'next-firebase-page' })), get: vi.fn(async () => user) } satisfies AdminDirectory;
  const configuration: AdminConfiguration = { environment: 'local', aiEnabled: false, backgroundJobsEnabled: false, semanticMode: 'off' };
  const catalog = () => [{ id: 'one', category: 'general', url: 'https://example.invalid/rss', publisher: 'One' }, { id: 'two', category: 'ciencia', url: 'https://example.invalid/rss', publisher: 'One' }];
  return { repository, directory, service: new AdminDashboardService(repository, directory, catalog, () => configuration, () => now) };
}

describe('AdminDashboardService read-only queries', () => {
  beforeEach(() => vi.restoreAllMocks());
  it('distinguishes known zero counts from uninstrumented Firebase totals and activity', async () => {
    const f = fixture(), response = await f.service.overview();
    expect(Object.keys(response.data.metrics)).toHaveLength(12);
    expect(response.data.metrics.articlesWithImage).toEqual({ value: 0, unit: 'count', state: 'available', source: 'verity.database', asOf: now.toISOString() });
    expect(response.data.metrics.activeUsers).toMatchObject({ value: null, state: 'not_instrumented' });
    expect(response.data.metrics.firebaseIdentities).toMatchObject({ value: null, state: 'not_instrumented' });
    expect(response.data.metrics.rssReferences.value).toBe(2); expect(response.data.metrics.rssUniqueFeeds.value).toBe(1);
    expect(response.meta).toMatchObject({ schemaVersion: 'verity-admin/v1', partial: false, sources: [{ key: 'verity', state: 'available' }], period: { from: null, to: null, timezone: 'UTC' } });
    expect(f.directory.list).not.toHaveBeenCalled(); expect(f.repository.profilesByIds).not.toHaveBeenCalled();
  });
  it('keeps available measurements when a database count fails without returning a private error', async () => {
    const f = fixture(); f.repository.countArticles.mockRejectedValue(Error('postgresql://secret@private-host/database'));
    const response = await f.service.overview();
    expect(response.meta.partial).toBe(true); expect(response.meta.sources).toEqual([{ key: 'verity', state: 'available', asOf: now.toISOString() }]); expect(response.data.metrics.articles).toMatchObject({ value: null, state: 'unavailable' });
    expect(response.data.metrics.analyzedArticles.value).toBe(2); expect(JSON.stringify(response)).not.toContain('private-host');
  });
  it('catalog remains an available source even if all database measurements are unavailable', async () => {
    const f = fixture();
    for (const [key, value] of Object.entries(f.repository)) if (key !== 'profilesByIds') value.mockRejectedValue(Error('database unavailable'));
    const response = await f.service.overview();
    expect(response.meta.partial).toBe(true); expect(response.meta.sources).toEqual([{ key: 'verity', state: 'available', asOf: now.toISOString() }]);
    expect(response.data.metrics.articles.value).toBeNull(); expect(response.data.metrics.rssReferences).toMatchObject({ value: 2, state: 'available' });
  });
  it.each([-1, NaN, Infinity, Number.MAX_SAFE_INTEGER+1])('invalid count %s is unknown rather than a misleading value', async value => {
    const f = fixture(); f.repository.countArticles.mockResolvedValue(value); expect((await f.service.overview()).data.metrics.articles.value).toBeNull();
  });
  it('lists only one bounded directory page and joins profile by UID without creating missing profiles', async () => {
    const f = fixture(), response = await f.service.users(20);
    expect(f.directory.list).toHaveBeenCalledWith(20, undefined); expect(f.repository.profilesByIds).toHaveBeenCalledWith([user.uid]);
    expect(response.data.items).toEqual([{ ...user, profile: { plan: 'FREE', deepAnalysis: false, createdAt: now.toISOString() } }]);
    expect(response.data.nextCursor).toMatch(/^[a-zA-Z0-9_-]+$/); expect(response.data.order).toBe('firebase-pagination');
    await f.service.users(20, response.data.nextCursor!); expect(f.directory.list).toHaveBeenLastCalledWith(20, 'next-firebase-page');
  });
  it('missing application profile remains null and empty pages do not access PostgreSQL', async () => {
    const f = fixture(); f.repository.profilesByIds.mockResolvedValue([]);
    expect((await f.service.users()).data.items[0]?.profile).toBeNull();
    f.repository.profilesByIds.mockClear(); f.directory.list.mockResolvedValue({ users: [], pageToken: undefined as unknown as string });
    expect((await f.service.users()).data.items).toEqual([]); expect(f.repository.profilesByIds).not.toHaveBeenCalled();
  });
  it.each(['', '%%%malformed', 'a'.repeat(4097), Buffer.from('{"v":1,"token":"x","extra":true}').toString('base64url'), Buffer.from('{"v":1,"token":"x\\ny"}').toString('base64url')])('invalid cursor is refused before directory or database access', async cursor => {
    const f = fixture(); await expect(f.service.users(20, cursor)).rejects.toMatchObject({ status: 400 });
    expect(f.directory.list).not.toHaveBeenCalled(); expect(f.repository.profilesByIds).not.toHaveBeenCalled();
  });
  it.each([0, -1, 101, 1.5, Infinity])('invalid limit %s fails before directory reads', async limit => {
    const f = fixture(); await expect(f.service.users(limit)).rejects.toMatchObject({ status: 400 }); expect(f.directory.list).not.toHaveBeenCalled();
  });
  it('detail reads exactly the selected account and does not fabricate a missing profile', async () => {
    const f = fixture(); f.repository.profilesByIds.mockResolvedValue([]);
    expect((await f.service.userById(user.uid)).data.profile).toBeNull(); expect(f.directory.get).toHaveBeenCalledWith(user.uid);
    expect(f.repository.profilesByIds).toHaveBeenCalledWith([user.uid]);
  });
  it.each(['', 'x'.repeat(129), '.', '..', 'id\n'])('invalid UID fails before provider access', async uid => {
    const f = fixture(); await expect(f.service.userById(uid)).rejects.toMatchObject({ status: 400 }); expect(f.directory.get).not.toHaveBeenCalled();
  });
  it.each(['reader.with-dots', 'reader with space', 'lector-ñ', 'custom/uid', 'custom\\uid'])('valid Firebase UID %s reaches exactly the selected account', async uid => {
    const f = fixture(); f.directory.get.mockResolvedValue({ ...user, uid });
    const response = await f.service.userById(uid);
    expect(response.data.uid).toBe(uid); expect(f.directory.get).toHaveBeenCalledWith(uid); expect(f.repository.profilesByIds).toHaveBeenCalledWith([uid]);
  });
  it('preserves monthly policies, no ENTERPRISE/daily limits, and chat still requires entitlement', () => {
    const f = fixture(), response = f.service.accessPolicies();
    expect(response.data.plans).toEqual([{ key: 'FREE', monthlyAnalysisLimit: 500, monthlyChatLimit: 20, chatRequiresEntitlement: true }, { key: 'PREMIUM', monthlyAnalysisLimit: 5000, monthlyChatLimit: 200, chatRequiresEntitlement: true }]);
    expect(JSON.stringify(response)).not.toContain('dailyAnalysisLimit'); expect(f.directory.list).not.toHaveBeenCalled(); expect(f.repository.countArticles).not.toHaveBeenCalled();
  });
  it('legacy catalog lists current entries and does not embed per-feed history', async () => {
    const f = fixture(); expect((await f.service.sources()).data.historyAvailable).toBe(false); expect((await f.service.sources()).data.items).toHaveLength(2);
    expect(f.service.configurationRead().data).toEqual({ environment: 'local', aiEnabled: false, backgroundJobsEnabled: false, semanticMode: 'off' });
    expect(f.directory.list).not.toHaveBeenCalled(); expect(f.repository.countArticles).not.toHaveBeenCalled();
  });
});
