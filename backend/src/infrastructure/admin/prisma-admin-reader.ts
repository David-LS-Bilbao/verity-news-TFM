import type { PrismaClient } from '@prisma/client';
import type { AdminReadRepository } from '../../application/admin/admin-dashboard.types';
import { UserPreferencesSchema } from '../http/schemas/user-profile.schema';

export class PrismaAdminReader implements AdminReadRepository {
  constructor(private readonly prisma: PrismaClient) {}
  countArticles() { return this.prisma.article.count(); }
  countArticlesWithImage() { return this.prisma.article.count({ where: { AND: [{ urlToImage: { not: null } }, { urlToImage: { not: '' } }] } }); }
  countAnalyzedArticles() { return this.prisma.article.count({ where: { analyzedAt: { not: null } } }); }
  countProfiles(plan?: 'FREE' | 'PREMIUM') { return this.prisma.user.count({ where: plan ? { subscriptionPlan: plan } : undefined }); }
  countPendingEmbeddingJobs() { return this.prisma.ragEmbeddingJob.count({ where: { state: { in: ['IN_FLIGHT', 'UNCERTAIN'] } } }); }
  async databaseBytes() {
    const rows = await this.prisma.$queryRaw<Array<{ bytes: bigint }>>`SELECT pg_database_size(current_database()) AS bytes`;
    const value = Number(rows[0]?.bytes);
    if (!Number.isSafeInteger(value) || value < 0) throw Error('Invalid database size');
    return value;
  }
  async profilesByIds(ids: string[]) {
    const profiles = await this.prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, subscriptionPlan: true, preferences: true, createdAt: true } });
    return profiles.map(profile => {
      const preferences = UserPreferencesSchema.safeParse(profile.preferences);
      return { id: profile.id, plan: profile.subscriptionPlan, deepAnalysis: preferences.success && preferences.data.entitlements?.deepAnalysis === true, createdAt: profile.createdAt.toISOString() };
    });
  }
}
