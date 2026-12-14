export const ADMIN_CAPABILITIES = [
  'users.plan.write', 'users.status.write', 'users.sessions.revoke', 'sources.write',
  'sources.sync', 'mba.write', 'mba.ai.request', 'operations.backup.request',
] as const;
export type AdminCapability = typeof ADMIN_CAPABILITIES[number];
export interface AdminAuthority {
  uid: string;
  owner: boolean;
  capabilities: AdminCapability[];
  reauthenticationRequired: boolean;
  mfaRequired: boolean;
  writesAvailable: boolean;
}
export interface AdminAccessSnapshot {
  uid: string;
  version: string;
  basePlan: 'FREE' | 'PREMIUM';
  baseDeepAnalysis: boolean;
  plan: 'FREE' | 'PREMIUM';
  deepAnalysis: boolean;
  override: { plan: 'FREE' | 'PREMIUM' | null; deepAnalysis: boolean | null; startsAt: string; expiresAt: string | null } | null;
  admin: boolean;
  owner: boolean;
  capabilities: AdminCapability[];
  disabled: boolean;
}
export type AdminOperationStatus = 'PENDING' | 'COMPLETED' | 'FAILED' | 'PARTIAL' | 'RECONCILIATION_REQUIRED';
export interface AdminOperation {
  id: string;
  actorUid: string;
  targetUid: string;
  action: string;
  reason: string;
  status: AdminOperationStatus;
  createdAt: string;
  completedAt: string | null;
  resultCode: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}
export interface AdminAudit { items: AdminOperation[]; nextCursor: string | null }
export type AdminMutationAction = 'access' | 'status' | 'revoke-sessions' | 'administration';
export interface AdminMutationRequest {
  uid: string;
  action: AdminMutationAction;
  payload: Record<string, unknown>;
}
export const ADMIN_CAPABILITY_LABELS: Record<AdminCapability, string> = {
  'users.plan.write': 'Cambiar planes y concesiones',
  'users.status.write': 'Bloquear y reactivar lectores',
  'users.sessions.revoke': 'Revocar sesiones de lectores',
  'sources.write': 'Gestionar fuentes de Verity',
  'sources.sync': 'Sincronizar fuentes de Verity y MBA',
  'mba.write': 'Gestionar medios y fuentes MBA',
  'mba.ai.request': 'Solicitar análisis de MBA',
  'operations.backup.request': 'Solicitar copias configuradas',
};
export const ADMIN_OPERATION_LABELS: Record<AdminOperationStatus, string> = {
  PENDING: 'Pendiente de confirmación', COMPLETED: 'Completada', FAILED: 'Fallida',
  PARTIAL: 'Resultado parcial', RECONCILIATION_REQUIRED: 'Requiere conciliación',
};