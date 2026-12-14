import type { PoolClient } from 'pg';

export const ADMIN_ACCESS_ACTIONS = ['access', 'status', 'revoke-sessions', 'administration'] as const;
export type AdminAccessAction = typeof ADMIN_ACCESS_ACTIONS[number];
export type AdminPlan = 'FREE' | 'PREMIUM';
export type AdminOperationStatus = 'PENDING' | 'COMPLETED' | 'FAILED' | 'PARTIAL' | 'RECONCILIATION_REQUIRED';
export interface AdminIdentityToken {
  uid: string; admin?: unknown; owner?: unknown; adminCapabilities?: unknown; auth_time?: unknown;
  firebase?: { sign_in_second_factor?: unknown; [key: string]: unknown }; [key: string]: unknown;
}
export interface AdminIdentityAccount {
  uid: string; disabled: boolean; customClaims?: Record<string, unknown>; tokensValidAfterTime?: string;
}
export interface AdminIdentity { token: AdminIdentityToken; account: AdminIdentityAccount }
export interface AdminIdentityWriter {
  getUser(uid: string): Promise<AdminIdentityAccount>;
  updateUser(uid: string, values: { disabled: boolean }): Promise<unknown>;
  setCustomUserClaims(uid: string, claims: Record<string, unknown>): Promise<unknown>;
  revokeRefreshTokens(uid: string): Promise<unknown>;
}
export interface AdminAccessOverride {
  plan: AdminPlan | null; deepAnalysis: boolean | null; startsAt: string; expiresAt: string | null;
}
export interface AdminAccessProfile {
  uid: string; basePlan: AdminPlan; baseDeepAnalysis: boolean; override: AdminAccessOverride | null; revision: number;
}
export interface AdminAccessSnapshot extends Omit<AdminAccessProfile, 'revision'> {
  version: string; plan: AdminPlan; deepAnalysis: boolean; admin: boolean; owner: boolean; capabilities: string[]; disabled: boolean;
}
export interface AdminOperation {
  id: string; actorUid: string; targetUid: string; action: AdminAccessAction; reason: string; status: AdminOperationStatus;
  createdAt: string; completedAt: string | null; resultCode: string | null;
  before: AdminAccessSnapshot | null; after: AdminAccessSnapshot | null;
}
export interface StoredAdminOperation extends AdminOperation { payloadHash: string; idempotencyKey: string }
export interface AdminOperationInput { actorUid: string; targetUid: string; action: AdminAccessAction; reason: string; payloadHash: string; idempotencyKey: string; before: AdminAccessSnapshot }
export interface AdminAccessPayload {
  expectedVersion: string; reason: string; plan?: AdminPlan | null; deepAnalysis?: boolean | null;
  startsAt?: string; expiresAt?: string | null; disabled?: boolean; admin?: boolean; capabilities?: string[];
}
export interface AdminAccessSession {
  getProfile(uid: string): Promise<AdminAccessProfile | null>;
  findOperation(actorUid: string, key: string): Promise<StoredAdminOperation | null>;
  barrier(): Promise<string | null>;
  beginIntent(input: AdminOperationInput): Promise<StoredAdminOperation>;
  checkpoint(operationId: string): Promise<void>;
  saveOverride(uid: string, revision: number, override: AdminAccessOverride, expectedBase: { plan: AdminPlan; deepAnalysis: boolean }): Promise<void>;
  complete(operationId: string, after: AdminAccessSnapshot): Promise<StoredAdminOperation>;
  fail(operationId: string, code: string, after: AdminAccessSnapshot | null): Promise<StoredAdminOperation>;
  uncertain(operationId: string, status: 'PARTIAL' | 'RECONCILIATION_REQUIRED', code: string, after: AdminAccessSnapshot | null): Promise<StoredAdminOperation>;
}
export interface AdminAccessStore {
  getProfile(uid: string): Promise<AdminAccessProfile | null>;
  isReady(): Promise<boolean>;
  getOperation(id: string): Promise<StoredAdminOperation | null>;
  listOperations(limit: number, cursor?: { createdAt: string; id: string }): Promise<StoredAdminOperation[]>;
  coordinated<T>(action: (session: AdminAccessSession) => Promise<T>): Promise<T>;
}
export interface AdminSqlConnection { query: PoolClient['query'] }
export class AdminAccessError extends Error {
  constructor(readonly status: 400 | 401 | 403 | 404 | 409 | 503, readonly code: string) { super(code); }
}
