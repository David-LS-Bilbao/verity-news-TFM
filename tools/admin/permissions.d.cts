export type AdminCapability = 'users.plan.write' | 'users.status.write' | 'users.sessions.revoke' | 'sources.write' | 'sources.sync' | 'mba.write' | 'mba.ai.request' | 'operations.backup.request';
export interface AdministrativeAuthority {
 uid: string;
 owner: boolean;
 capabilities: AdminCapability[];
 reauthenticationRequired: boolean;
 mfaRequired: boolean;
}
export const ALL_CAPABILITIES: readonly AdminCapability[];
export function inspectAuthority(token: unknown, account: unknown, nowMs?: number): AdministrativeAuthority;
export function hasCapability(authority: unknown, capability: unknown): boolean;
