export interface RetentionEnvironment {
  [key: string]: string | undefined;
  VERITY_AI_RUN_RETENTION_DAYS?: string;
  VERITY_AI_DEBUG_RETENTION_DAYS?: string;
}
export interface RetentionPolicy {
  readonly runRetentionDays: number;
  readonly debugPayloadRetentionDays: number;
}

/** A missing setting preserves legacy retention; an explicit invalid value never silently expands it. */
export function readRetentionPolicy(env: RetentionEnvironment = process.env): Readonly<RetentionPolicy> {
  function days(value: string | undefined, fallback: number, maximum: number): number {
    if (value === undefined) return fallback;
    if (typeof value !== 'string' || value.trim() !== value || !/^[1-9]\d*$/.test(value)) throw new Error('Invalid AI retention policy');
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed > maximum) throw new Error('Invalid AI retention policy');
    return parsed;
  }
  const runRetentionDays = days(env.VERITY_AI_RUN_RETENTION_DAYS, 180, 180);
  const debugPayloadRetentionDays = days(env.VERITY_AI_DEBUG_RETENTION_DAYS, 30, 30);
  if (debugPayloadRetentionDays > runRetentionDays) throw new Error('Invalid AI retention policy');
  return Object.freeze({ runRetentionDays, debugPayloadRetentionDays });
}
