import { createHash } from 'node:crypto';
import type { AdminAccessOverride, AdminAccessProfile, AdminAccessSnapshot, AdminIdentityAccount, AdminPlan } from './admin-access.types';

/** An invalid persisted override cannot expand an entitlement. The base is never rewritten by this resolver. */
export function resolveEffectiveAccess(basePlan: AdminPlan, baseDeepAnalysis: boolean, override: AdminAccessOverride | null, now: Date = new Date()): { plan: AdminPlan; deepAnalysis: boolean } {
  if (!override) return { plan: basePlan, deepAnalysis: basePlan === 'PREMIUM' || baseDeepAnalysis === true };
  const start = Date.parse(override.startsAt), end = override.expiresAt === null ? Infinity : Date.parse(override.expiresAt);
  if (!Number.isFinite(start) || (end !== Infinity && !Number.isFinite(end)) || end <= start || !Number.isFinite(now.getTime()) ||
      (override.plan !== null && override.plan !== 'FREE' && override.plan !== 'PREMIUM') || (override.deepAnalysis !== null && typeof override.deepAnalysis !== 'boolean')) return { plan: 'FREE', deepAnalysis: false };
  const active = start <= now.getTime() && now.getTime() < end;
  const plan = active && override.plan !== null ? override.plan : basePlan;
  const entitlement = active && override.deepAnalysis !== null ? override.deepAnalysis : baseDeepAnalysis;
  return { plan, deepAnalysis: plan === 'PREMIUM' || entitlement === true };
}
export function snapshot(profile: AdminAccessProfile, account: AdminIdentityAccount, capabilities: string[], now: Date): AdminAccessSnapshot {
  const claims = account.customClaims ?? {};
  // Only policy fields enter the version; an expiring grant does not change it just by passage of time.
  const version = createHash('sha256').update(JSON.stringify({ uid: account.uid, disabled: account.disabled, admin: claims.admin ?? null,
    owner: claims.owner ?? null, capabilities: claims.adminCapabilities ?? null, revoked: account.tokensValidAfterTime ?? null,
    basePlan: profile.basePlan, baseDeepAnalysis: profile.baseDeepAnalysis, revision: profile.revision, override: profile.override })).digest('hex');
  const { revision: _revision, ...selected } = profile;
  return { ...selected, version, ...resolveEffectiveAccess(profile.basePlan, profile.baseDeepAnalysis, profile.override, now),
    admin: claims.admin === true, owner: claims.owner === true, capabilities, disabled: account.disabled };
}
