import type { PrismaClient } from '@prisma/client';
import { resolveEffectiveAccess } from '../../application/admin/admin-access.policy';
import { readAdminAccessOverride } from './admin-access.effective';
import { safeParseUserEntitlements, safeParseUserPreferences } from '../http/schemas/user-profile.schema';

/** Resolve grants on every authorization/accounting read, preserving the original profile. */
export async function effectiveProfileAccess(prisma: Pick<PrismaClient, '$queryRaw'>, user: { id: string; subscriptionPlan: 'FREE'|'PREMIUM'; preferences: unknown }, now = new Date()) {
  const preferences = safeParseUserPreferences(user.preferences);
  const base = safeParseUserEntitlements(preferences.entitlements);
  const policy = await readAdminAccessOverride(prisma, user.id);
  return resolveEffectiveAccess(user.subscriptionPlan, base.deepAnalysis, policy, now);
}
