/** Read-only administrative overview. No raw database errors or private rows leave this use case. */
export const MBA_ADMIN_METRIC_KEYS = [
  'countries', 'outlets', 'feeds', 'activeFeeds', 'articles', 'completedAnalyses',
  'pendingAnalyses', 'databaseBytes',
] as const;
export type MbaAdminMetricKey = typeof MBA_ADMIN_METRIC_KEYS[number];
export type AdminEnvironment = 'local' | 'staging' | 'production' | 'unknown';
export interface MbaAdminOverviewReader {
  readMetric(key: MbaAdminMetricKey): Promise<number>;
}
export interface MbaAdminMetric {
  value: number | null;
  unit: 'count' | 'bytes';
  state: 'available' | 'unavailable';
  source: 'mba.database';
  asOf: string | null;
}
export interface MbaAdminOverviewEnvelope {
  success: true;
  data: { module: 'mba'; environment: AdminEnvironment; metrics: Record<MbaAdminMetricKey, MbaAdminMetric> };
  meta: {
    schemaVersion: 'verity-admin/v1';
    observedAt: string;
    period: { from: null; to: null; timezone: 'UTC' };
    sources: Array<{ key: 'mba'; state: 'available' | 'unavailable'; asOf: string | null }>;
    partial: boolean;
  };
}

export class ReadMbaAdminOverview {
  constructor(
    private readonly reader: MbaAdminOverviewReader,
    private readonly environment: AdminEnvironment,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(): Promise<MbaAdminOverviewEnvelope> {
    const entries = await Promise.all(MBA_ADMIN_METRIC_KEYS.map(async key => {
      let value: number | null = null;
      try {
        const measured = await this.reader.readMetric(key);
        if (Number.isSafeInteger(measured) && measured >= 0) value = measured;
      } catch { /* Unknown measurements are represented explicitly, without the provider message. */ }
      const available = value !== null;
      const metric: MbaAdminMetric = {
        value,
        unit: key === 'databaseBytes' ? 'bytes' : 'count',
        state: available ? 'available' : 'unavailable',
        source: 'mba.database',
        asOf: available ? this.now().toISOString() : null,
      };
      return [key, metric] as const;
    }));
    const observedAt = this.now().toISOString();
    const availableCount = entries.filter(([, metric]) => metric.state === 'available').length;
    return {
      success: true,
      data: { module: 'mba', environment: this.environment, metrics: Object.fromEntries(entries) as Record<MbaAdminMetricKey, MbaAdminMetric> },
      meta: {
        schemaVersion: 'verity-admin/v1', observedAt,
        period: { from: null, to: null, timezone: 'UTC' },
        sources: [{ key: 'mba', state: availableCount ? 'available' : 'unavailable', asOf: availableCount ? observedAt : null }],
        partial: availableCount !== MBA_ADMIN_METRIC_KEYS.length,
      },
    };
  }
}
