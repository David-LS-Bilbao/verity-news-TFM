export type AdminSourceState = 'available' | 'unavailable' | 'stale' | 'not_instrumented';
export type AdminEnvironment = 'local' | 'staging' | 'production' | 'unknown';
export interface AdminMetric {
  value: number | string | null;
  unit: 'count' | 'bytes' | 'microEUR' | 'datetime' | 'status';
  state: AdminSourceState;
  source: string;
  asOf: string | null;
}
export interface AdminMeta {
  schemaVersion: 'verity-admin/v1';
  observedAt: string;
  period: { from: string | null; to: string | null; timezone: 'UTC' };
  sources: Array<{ key: string; state: AdminSourceState; asOf: string | null }>;
  partial: boolean;
}
export interface AdminEnvelope<T> { success: true; data: T; meta: AdminMeta }
export interface AdminOverview {
  module: 'verity' | 'mba';
  environment: AdminEnvironment;
  metrics: Record<string, AdminMetric>;
}
export interface AdminUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  providers: string[];
  emailVerified: boolean;
  disabled: boolean;
  admin: boolean;
  profile: { plan: 'FREE' | 'PREMIUM'; deepAnalysis: boolean; createdAt: string } | null;
}
export interface AdminUsers { items: AdminUser[]; nextCursor: string | null; order: 'firebase-pagination' }
export interface AdminPolicies {
  plans: Array<{ key: 'FREE' | 'PREMIUM'; monthlyAnalysisLimit: number; monthlyChatLimit: number; chatRequiresEntitlement: true }>;
  version: string;
}
export interface AdminSources {
  items: Array<{ id: string; category: string; url: string; publisher: string }>;
  historyAvailable: false;
}
export interface AdminConfiguration {
  environment: AdminEnvironment;
  aiEnabled: boolean | null;
  backgroundJobsEnabled: boolean | null;
  semanticMode: string;
}
export interface AdminLocalStatus {
  metrics: Record<string, AdminMetric>;
  storageState: 'normal' | 'warning' | 'retention_due' | 'blocked' | 'unknown';
  retentionMode: 'preview' | 'unknown';
}
export interface AdminDashboard { verity: AdminOverview | null; mba: AdminOverview | null; local: AdminLocalStatus }
