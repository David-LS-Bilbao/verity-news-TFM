import type { PrismaClient } from '@prisma/client';
import type { AdminEnvironment, MbaAdminMetricKey, MbaAdminOverviewReader } from '../../application/admin/read-admin-overview';

export type MbaAdminOverviewDatabase = Pick<PrismaClient, 'country' | 'outlet' | 'rssFeed' | 'article' | 'articleBiasAnalysis' | '$queryRaw'>;

/** An allowlisted metric dispatch, never a browser-provided query or relation name. */
export class PrismaMbaAdminOverviewReader implements MbaAdminOverviewReader {
  constructor(private readonly database: MbaAdminOverviewDatabase) {}

  async readMetric(key: MbaAdminMetricKey): Promise<number> {
    switch (key) {
      case 'countries': return this.database.country.count();
      case 'outlets': return this.database.outlet.count();
      case 'feeds': return this.database.rssFeed.count();
      case 'activeFeeds': return this.database.rssFeed.count({ where: { isActive: true } });
      case 'articles': return this.database.article.count();
      case 'completedAnalyses': return this.database.articleBiasAnalysis.count({ where: { status: 'COMPLETED' } });
      case 'pendingAnalyses': return this.database.articleBiasAnalysis.count({ where: { status: 'PENDING' } });
      case 'databaseBytes': {
        const rows = await this.database.$queryRaw<Array<{ bytes: string }>>`SELECT pg_database_size(current_database())::text AS bytes`;
        if (rows.length !== 1 || !/^\d+$/.test(rows[0]?.bytes ?? '')) throw new Error('Database size unavailable');
        const bytes = Number(rows[0]!.bytes);
        if (!Number.isSafeInteger(bytes) || bytes < 0) throw new Error('Database size unavailable');
        return bytes;
      }
    }
  }
}

export function mbaAdminEnvironment(env: NodeJS.ProcessEnv = process.env): AdminEnvironment {
  if (env.VERITY_LOCAL_PERSISTENT === 'true') return 'local';
  if (env.FIREBASE_PROJECT_ID?.includes('staging')) return 'staging';
  if (env.NODE_ENV === 'production' && env.FIREBASE_PROJECT_ID) return 'production';
  return 'unknown';
}
