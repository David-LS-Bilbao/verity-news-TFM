export interface RetentionPolicy {
  readonly runRetentionDays: number;
  readonly debugPayloadRetentionDays: number;
}

export function readRetentionPolicy(env: Readonly<Record<string, string | undefined>> = process.env): Readonly<RetentionPolicy> {
  const integer = (name: string, fallback: number, maximum: number): number => {
    const value = env[name];
    if (value === undefined) return fallback;
    if (typeof value !== 'string' || value.trim() !== value || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) > maximum) {
      throw new Error('Invalid MBA observability retention configuration');
    }
    return Number(value);
  };
  const runRetentionDays = integer('MBA_AI_RUN_RETENTION_DAYS', 180, 180);
  const debugPayloadRetentionDays = integer('MBA_AI_DEBUG_RETENTION_DAYS', 30, 30);
  if (debugPayloadRetentionDays > runRetentionDays) throw new Error('Invalid MBA observability retention configuration');
  return Object.freeze({ runRetentionDays, debugPayloadRetentionDays });
}

export function retentionDates(referenceDate: Date, runRetentionDays: number): { referenceDate: Date; runRetentionCutoff: Date } {
  if (!(referenceDate instanceof Date) || !Number.isFinite(referenceDate.getTime())) throw new Error('Invalid retention reference date');
  const reference = new Date(referenceDate.getTime());
  const cutoff = new Date(reference.getTime() - runRetentionDays * 24 * 60 * 60 * 1000);
  if (!Number.isFinite(cutoff.getTime())) throw new Error('Invalid retention cutoff date');
  return { referenceDate: reference, runRetentionCutoff: cutoff };
}
