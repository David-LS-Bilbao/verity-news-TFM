import { Prisma, type PrismaClient } from '@prisma/client';
import { UnauthorizedError, ValidationError } from '../../domain/errors/domain.error';

/** Base profile only. Administrative grants remain in their separate policy table. */
export interface LockedOwnProfile {
  id: string;
  email: string;
  name: string | null;
  picture: string | null;
  location: string | null;
  subscriptionPlan: 'FREE' | 'PREMIUM';
  preferences: unknown;
  usageStats: unknown;
  createdAt: Date;
  updatedAt: Date;
}

/** Serialize base-profile writers with accounting/admin readers on the same PostgreSQL row. */
export async function withOwnProfileLock<T>(
  prisma: PrismaClient,
  uid: string,
  operation: (tx: Prisma.TransactionClient, current: LockedOwnProfile) => Promise<T>,
): Promise<T> {
  if (typeof uid !== 'string' || !uid || uid.length > 128 || /[\u0000-\u001f\u007f]/.test(uid)) throw new ValidationError('Invalid user identity');
  return prisma.$transaction(async tx => {
    const rows = await tx.$queryRaw<LockedOwnProfile[]>(Prisma.sql`
      SELECT "id", "email", "name", "picture", "location", "subscription_plan" AS "subscriptionPlan",
        "preferences", "usageStats", "createdAt", "updatedAt"
      FROM "users" WHERE "id" = ${uid} FOR UPDATE`);
    const current = rows[0];
    if (!current || current.id !== uid) throw new UnauthorizedError('User account no longer exists');
    return operation(tx, current);
  }, { isolationLevel: 'ReadCommitted', maxWait: 5000, timeout: 15000 });
}
