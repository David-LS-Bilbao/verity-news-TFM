/** UTC monthly rollover shares the exact user-row lock used by quota reservations. */
import cron, { ScheduledTask } from 'node-cron';
import { PrismaClient } from '@prisma/client';
import { rolloverMonthlyUsage } from '../monitoring/monthly-usage';
export class QuotaResetJob {
  private monthlyTask?: ScheduledTask;
  constructor(private readonly prisma: PrismaClient) {}
  /** Legacy entry point kept inert: no daily quota was introduced or reset. */
  async runDailyReset(): Promise<number> { return 0; }
  async runMonthlyReset(referenceDate = new Date()): Promise<number> {
    try {
      const users = await this.prisma.user.findMany({ select: { id: true } });
      let changed = 0;
      for (const user of users) if (await rolloverMonthlyUsage(user.id, referenceDate, this.prisma)) changed++;
      return changed;
    } catch {
      console.error('[QuotaResetJob] Monthly rollover failed');
      return 0;
    }
  }
  start(): void {
    if (this.monthlyTask) return;
    this.monthlyTask = cron.schedule('0 0 1 * *', async () => { await this.runMonthlyReset(); }, { timezone: 'UTC' });
    console.log('Quota Reset Job started: monthly UTC only');
  }
  stop(): void {
    this.monthlyTask?.stop();this.monthlyTask?.destroy();this.monthlyTask=undefined;
    console.log('Quota Reset Job stopped');
  }
}
