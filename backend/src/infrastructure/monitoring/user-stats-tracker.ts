/** Persistent monthly accounting. All writers use the same PostgreSQL user-row lock. */
import { reserveMonthlyUsage, settleMonthlyUsage, incrementMonthlyUsage, rolloverMonthlyUsage, personalMonthlyUsage, UsageReservation, UsageResource } from './monthly-usage';
export class UserStatsTracker {
  static reserveUsage(userId: string, resource: UsageResource, requestId: string, payload: string): Promise<UsageReservation> {
    return reserveMonthlyUsage(userId, resource, requestId, payload);
  }
  static completeUsage(reservation: UsageReservation): Promise<void> { return settleMonthlyUsage(reservation, 'consumed'); }
  static releaseUsage(reservation: UsageReservation): Promise<void> { return settleMonthlyUsage(reservation, 'not-started'); }
  static getPersonalUsage(userId: string) { return personalMonthlyUsage(userId); }
  static incrementArticlesAnalyzed(userId: string, count = 1): Promise<void> { return incrementMonthlyUsage(userId, 'articlesAnalyzed', count); }
  static incrementSearches(userId: string, count = 1): Promise<void> { return incrementMonthlyUsage(userId, 'searchesPerformed', count); }
  static incrementChatMessages(userId: string, count = 1): Promise<void> { return incrementMonthlyUsage(userId, 'chatMessages', count); }
  /** Idempotent rollover only; never erase the active month's counters or reservations. */
  static async resetMonthlyStats(userId: string): Promise<void> { await rolloverMonthlyUsage(userId); }
}
