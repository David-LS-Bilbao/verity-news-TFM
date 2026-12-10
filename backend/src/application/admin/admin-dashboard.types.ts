/** Read-only administrative contracts. No SDK or persistence dependency. */
export type AdminState = 'available' | 'unavailable' | 'stale' | 'not_instrumented';
export type AdminEnvironment = 'local' | 'staging' | 'production' | 'unknown';
export interface AdminMetric { value: number | string | null; unit: 'count' | 'bytes' | 'microEUR' | 'datetime' | 'status'; state: AdminState; source: string; asOf: string | null }
export interface AdminEnvelope<T> { success: true; data: T; meta: { schemaVersion: 'verity-admin/v1'; observedAt: string; period: { from: null; to: null; timezone: 'UTC' }; sources: Array<{ key: string; state: AdminState; asOf: string | null }>; partial: boolean } }
export interface AdminProfile { id: string; plan: 'FREE' | 'PREMIUM'; deepAnalysis: boolean; createdAt: string }
export interface DirectoryUser { uid: string; email: string | null; displayName: string | null; providers: string[]; emailVerified: boolean; disabled: boolean; admin: boolean }
export interface AdminUser extends DirectoryUser { profile: Omit<AdminProfile, 'id'> | null }
export interface AdminReadRepository {
  countArticles(): Promise<number>;
  countArticlesWithImage(): Promise<number>;
  countAnalyzedArticles(): Promise<number>;
  countProfiles(plan?: 'FREE' | 'PREMIUM'): Promise<number>;
  countPendingEmbeddingJobs(): Promise<number>;
  databaseBytes(): Promise<number>;
  profilesByIds(ids: string[]): Promise<AdminProfile[]>;
}
export interface AdminDirectory { list(limit: number, pageToken?: string): Promise<{ users: DirectoryUser[]; pageToken?: string }>; get(uid: string): Promise<DirectoryUser> }
export interface AdminFeed { id: string; category: string; url: string; publisher: string }
export interface AdminConfiguration { environment: AdminEnvironment; aiEnabled: boolean | null; backgroundJobsEnabled: boolean | null; semanticMode: string }
export class AdminReadError extends Error { constructor(readonly status: 400 | 404 | 503, readonly code: string) { super(code); } }
