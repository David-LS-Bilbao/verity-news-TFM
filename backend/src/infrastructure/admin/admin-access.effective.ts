import type { PrismaClient } from '@prisma/client';
import type { AdminAccessOverride } from '../../application/admin/admin-access.types';

interface RawOverride { plan: 'FREE' | 'PREMIUM' | null; deep_analysis: boolean | null; starts_at: Date; expires_at: Date | null }
/** No write or fallback on storage failure: the caller must deny rather than ignore a policy. */
export async function readAdminAccessOverride(prisma: Pick<PrismaClient, '$queryRaw'>, uid: string): Promise<AdminAccessOverride | null> {
  const rows = await prisma.$queryRaw<RawOverride[]>`SELECT plan, deep_analysis, starts_at, expires_at FROM admin_user_access WHERE user_id = ${uid}`;
  const value = rows[0];
  return value ? { plan: value.plan, deepAnalysis: value.deep_analysis, startsAt: value.starts_at.toISOString(), expiresAt: value.expires_at?.toISOString() ?? null } : null;
}
