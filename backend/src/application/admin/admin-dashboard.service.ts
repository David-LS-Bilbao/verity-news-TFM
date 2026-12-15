import { USER_PLANS } from '../../config/constants';
import type { AdminConfiguration, AdminDirectory, AdminEnvelope, AdminFeed, AdminMetric, AdminProfile, AdminReadRepository, AdminUser } from './admin-dashboard.types';
import { AdminReadError } from './admin-dashboard.types';

const validUid = (uid: unknown): uid is string => typeof uid === 'string' && uid.length > 0 && uid.length <= 128 && !/[\u0000-\u001f\u007f]/.test(uid) && uid !== '.' && uid !== '..';
function pageToken(cursor: string | undefined): string | undefined {
  if (cursor === undefined) return undefined;
  if (!cursor || cursor.length > 4096 || !/^[a-zA-Z0-9_-]+$/.test(cursor)) throw new AdminReadError(400, 'VALIDATION_ERROR');
  try {
    const bytes = Buffer.from(cursor, 'base64url');
    if (bytes.toString('base64url') !== cursor) throw Error('Non-canonical cursor');
    const decoded: unknown = JSON.parse(bytes.toString('utf8'));
    if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) throw Error('Cursor shape');
    const record = decoded as Record<string, unknown>;
    if (Object.keys(record).sort().join(',') !== 'token,v' || record.v !== 1 || typeof record.token !== 'string' || !record.token || record.token.length > 2048 || /[\u0000-\u0020\u007f]/.test(record.token)) throw Error('Cursor payload');
    return record.token;
  } catch { throw new AdminReadError(400, 'VALIDATION_ERROR'); }
}
function nextCursor(token: string | undefined): string | null {
  if (token === undefined) return null;
  if (!token || token.length > 2048 || /[\u0000-\u0020\u007f]/.test(token)) throw new AdminReadError(503, 'IDENTITY_UNAVAILABLE');
  return Buffer.from(JSON.stringify({ v: 1, token }), 'utf8').toString('base64url');
}

export class AdminDashboardService {
  constructor(private readonly repository: AdminReadRepository, private readonly directory: AdminDirectory,
    private readonly catalog: () => AdminFeed[] | Promise<AdminFeed[]>, private readonly configuration: () => AdminConfiguration,
    private readonly clock: () => Date = () => new Date(),
    private readonly planSource: () => {version:string} & Record<'FREE'|'PRO',{monthlyAnalysisLimit:number;monthlyChatLimit:number}>
      = () => ({version:'monthly-constants/v1',...USER_PLANS})) {}

  private envelope<T>(data: T, partial = false): AdminEnvelope<T> {
    return { success: true, data, meta: { schemaVersion: 'verity-admin/v1', observedAt: this.clock().toISOString(),
      period: { from: null, to: null, timezone: 'UTC' }, sources: [{ key: 'verity', state: 'available', asOf: this.clock().toISOString() }], partial } };
  }

  async overview() {
    const tasks: Array<[string, () => Promise<number>, 'count' | 'bytes']> = [
      ['articles', () => this.repository.countArticles(), 'count'],
      ['articlesWithImage', () => this.repository.countArticlesWithImage(), 'count'],
      ['analyzedArticles', () => this.repository.countAnalyzedArticles(), 'count'],
      ['profiles', () => this.repository.countProfiles(), 'count'],
      ['freeProfiles', () => this.repository.countProfiles('FREE'), 'count'],
      ['premiumProfiles', () => this.repository.countProfiles('PREMIUM'), 'count'],
      ['pendingEmbeddingJobs', () => this.repository.countPendingEmbeddingJobs(), 'count'],
      ['databaseBytes', () => this.repository.databaseBytes(), 'bytes'],
    ];
    const results = await Promise.all(tasks.map(async ([key, read, unit]) => {
      try { const value = await read(); if (!Number.isSafeInteger(value) || value < 0) throw Error('Invalid measurement');
        return [key, { value, unit, state: 'available', source: 'verity.database', asOf: this.clock().toISOString() }] as const;
      } catch { return [key, { value: null, unit, state: 'unavailable', source: 'verity.database', asOf: null }] as const; }
    }));
    const metrics: Record<string, AdminMetric> = Object.fromEntries(results);
    for (const [key] of [['activeUsers', 'verity:activity'], ['firebaseIdentities', 'firebase:directory']])
      metrics[key!] = { value: null, unit: 'count', state: 'not_instrumented', source: 'not_instrumented', asOf: null };
    const feeds = await this.catalog(), asOf = this.clock().toISOString();
    metrics.rssReferences = { value: feeds.length, unit: 'count', state: 'available', source: 'verity.catalog', asOf };
    metrics.rssUniqueFeeds = { value: new Set(feeds.map(feed => feed.url)).size, unit: 'count', state: 'available', source: 'verity.catalog', asOf };
    const failed = results.some(([, metric]) => metric.state !== 'available');
    return this.envelope({ module: 'verity' as const, environment: this.configuration().environment, metrics }, failed);
  }

  async users(limit = 20, cursor?: string) {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new AdminReadError(400, 'VALIDATION_ERROR');
    const token = pageToken(cursor);
    const page = await this.directory.list(limit, token);
    if (!Array.isArray(page.users) || page.users.length > limit || page.users.some(user => !validUid(user.uid)) || new Set(page.users.map(user => user.uid)).size !== page.users.length) throw new AdminReadError(503, 'IDENTITY_UNAVAILABLE');
    const next = nextCursor(page.pageToken);
    const profiles = page.users.length ? await this.repository.profilesByIds(page.users.map(user => user.uid)) : [];
    return this.envelope({ items: page.users.map(user => this.user(user, profiles)), nextCursor: next, order: 'firebase-pagination' as const });
  }

  async userById(uid: string) {
    if (!validUid(uid)) throw new AdminReadError(400, 'VALIDATION_ERROR');
    const user = await this.directory.get(uid);
    if (user.uid !== uid) throw new AdminReadError(503, 'IDENTITY_UNAVAILABLE');
    const profiles = await this.repository.profilesByIds([uid]);
    return this.envelope(this.user(user, profiles));
  }

  private user(user: Awaited<ReturnType<AdminDirectory['get']>>, profiles: AdminProfile[]): AdminUser {
    const p = profiles.find(profile => profile.id === user.uid);
    return { uid: user.uid, email: user.email, displayName: user.displayName, providers: [...user.providers],
      emailVerified: user.emailVerified, disabled: user.disabled, admin: user.admin,
      profile: p ? { plan: p.plan, deepAnalysis: p.deepAnalysis, createdAt: p.createdAt } : null };
  }

  accessPolicies() {
    const plans=this.planSource();
    return this.envelope({ version: plans.version, plans: [
      { key: 'FREE' as const, monthlyAnalysisLimit: plans.FREE.monthlyAnalysisLimit, monthlyChatLimit: plans.FREE.monthlyChatLimit, chatRequiresEntitlement: true as const },
      { key: 'PREMIUM' as const, monthlyAnalysisLimit: plans.PRO.monthlyAnalysisLimit, monthlyChatLimit: plans.PRO.monthlyChatLimit, chatRequiresEntitlement: true as const },
    ] });
  }
  async sources() { return this.envelope({ items: await this.catalog(), historyAvailable: false as const }); }
  configurationRead() { return this.envelope(this.configuration()); }
}
