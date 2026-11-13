/**
 * News Cleanup Job (Sprint 19.5 - Tarea 1: Limpieza Automática)
 *
 * Automated Cron Job for cleaning up old news articles:
 * - Runs daily at 2:00 AM UTC (0 2 * * *)
 * - Deletes articles older than 30 days
 * - PRESERVES articles that are favorited by any user
 *
 * Business Rules:
 * 1. Article age is calculated from publishedAt field
 * 2. An article is preserved if it exists in the Favorite table (any userId)
 * 3. Deletion is permanent and cannot be undone
 *
 * Error Handling:
 * - Catches database errors and logs them without crashing the server
 * - Job continues running even if a single cleanup fails
 */

import cron, { ScheduledTask } from 'node-cron';
import { Prisma, PrismaClient } from '@prisma/client';

export class CleanupNewsJob {
  private cleanupTask?: ScheduledTask;
  private readonly RETENTION_DAYS = 30;

  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Deletes articles older than RETENTION_DAYS that are NOT favorited
   * Called daily at 2:00 AM (0 2 * * *)
   *
   * @returns Object with deletedCount and preservedCount
   */
  async runCleanup(): Promise<{ deletedCount: number; preservedCount: number }> {
    try {
      const cutoffDate = new Date(Date.now() - this.RETENTION_DAYS * 24 * 60 * 60 * 1000);
      return await this.prisma.$transaction(async (tx) => {
        // Favorite inserts take a FK KEY SHARE lock on their parent article. Lock parents first,
        // then read favorites in a fresh READ COMMITTED statement: a committed favorite cannot
        // land between this check and the cascade deletion. Stable ordering avoids job deadlocks.
        const oldArticles = await tx.$queryRaw<Array<{ id: string; title: string }>>(Prisma.sql`
          SELECT "id", "title" FROM "articles"
          WHERE "publishedAt" < ${cutoffDate}
          ORDER BY "id" FOR UPDATE
        `);
        if (oldArticles.length === 0) return { deletedCount: 0, preservedCount: 0 };
        const favorites = await tx.favorite.findMany({
          where: { articleId: { in: oldArticles.map(article => article.id) } },
          select: { articleId: true }, distinct: ['articleId'],
        });
        const preserved = new Set(favorites.map(favorite => favorite.articleId));
        const deletableIds = oldArticles.filter(article => !preserved.has(article.id)).map(article => article.id);
        const deleted = deletableIds.length
          ? await tx.article.deleteMany({ where: { id: { in: deletableIds } } })
          : { count: 0 };
        return { deletedCount: deleted.count, preservedCount: preserved.size };
      }, { isolationLevel: 'ReadCommitted', maxWait: 10000, timeout: 30000 });
    } catch {
      // Preserve the public job contract without exposing DB URLs or raw driver diagnostics.
      console.error('[CleanupNewsJob] Cleanup failed; no successful cleanup is reported');
      return { deletedCount: 0, preservedCount: 0 };
    }
  }

  /**
   * Starts the cron job
   * Runs daily at 2:00 AM UTC (0 2 * * *)
   *
   * This should be called once on server startup
   */
  start(): void {
    try {
      // Schedule cleanup at 2:00 AM daily (low traffic time)
      this.cleanupTask = cron.schedule('0 2 * * *', async () => {
        await this.runCleanup();
      }, { timezone: 'UTC' });

      console.log('✅ News Cleanup Job started');
      console.log('   🗑️  Daily cleanup: Every day at 02:00 (UTC)');
      console.log(`   📅 Retention period: ${this.RETENTION_DAYS} days`);
    } catch (error) {
      console.error('[CleanupNewsJob] Failed to start:', error);
      throw error; // Critical: can't continue without job scheduler
    }
  }

  /**
   * Stops the cron job
   * Should be called on graceful shutdown
   */
  stop(): void {
    if (this.cleanupTask) {
      this.cleanupTask.stop();
      this.cleanupTask.destroy();
    }

    console.log('⏹️  News Cleanup Job stopped');
  }

  /**
   * Manual cleanup trigger (for testing or manual execution)
   * Can be called from an admin endpoint if needed
   */
  async manualCleanup(): Promise<{ deletedCount: number; preservedCount: number }> {
    console.log('🔧 Manual cleanup triggered');
    return this.runCleanup();
  }
}
