import { describe, expect, it } from 'vitest';
import { readRetentionPolicy, retentionDates } from '../../src/infrastructure/observability/retention-policy';

describe('bounded MBA retention policy', () => {
  it('preserves defaults and freezes the policy', () => {
    const result = readRetentionPolicy({});
    expect(result).toEqual({ runRetentionDays: 180, debugPayloadRetentionDays: 30 });
    expect(Object.isFrozen(result)).toBe(true);
  });
  it('accepts explicitly shorter compatible periods and snapshots environment values', () => {
    const env = { MBA_AI_RUN_RETENTION_DAYS: '10', MBA_AI_DEBUG_RETENTION_DAYS: '2' };
    const policy = readRetentionPolicy(env); env.MBA_AI_RUN_RETENTION_DAYS = '180';
    expect(policy).toEqual({ runRetentionDays: 10, debugPayloadRetentionDays: 2 });
  });
  it.each(['', ' ', '0', '-1', '1.5', '1e2', '01', '181', 'Infinity', 'NaN', 'private-secret'])('rejects invalid run configuration %s without echoing it', value => {
    expect(() => readRetentionPolicy({ MBA_AI_RUN_RETENTION_DAYS: value })).toThrow('Invalid MBA observability retention configuration');
    try { readRetentionPolicy({ MBA_AI_RUN_RETENTION_DAYS: value }); } catch (error) { expect((error as Error).message).not.toContain('private-secret'); }
  });
  it.each(['', '0', '31', '2.5', ' 2', '2 ', '0002'])('rejects invalid debug configuration %s', value => {
    expect(() => readRetentionPolicy({ MBA_AI_DEBUG_RETENTION_DAYS: value })).toThrow();
  });
  it('rejects non-string injected settings instead of coercing them', () => {
    for (const value of [2, null, true, {}, [], '180\n', '2\r\n']) expect(() => readRetentionPolicy({ MBA_AI_RUN_RETENTION_DAYS: value as unknown as string })).toThrow();
  });
  it('does not allow debug payloads to outlive retained runs', () => {
    expect(() => readRetentionPolicy({ MBA_AI_RUN_RETENTION_DAYS: '10' })).toThrow();
    expect(() => readRetentionPolicy({ MBA_AI_RUN_RETENTION_DAYS: '10', MBA_AI_DEBUG_RETENTION_DAYS: '11' })).toThrow();
  });
  it('uses exact UTC durations and does not mutate a reference', () => {
    const reference = new Date('2026-06-30T12:00:00.000Z');
    const result = retentionDates(reference, 10);
    expect(result.runRetentionCutoff).toEqual(new Date('2026-06-20T12:00:00.000Z'));
    reference.setUTCFullYear(2099);
    expect(result.referenceDate).toEqual(new Date('2026-06-30T12:00:00.000Z'));
  });
  it.each([new Date('invalid'), '2026-06-30', null, undefined])('rejects invalid explicit reference %s', value => {
    expect(() => retentionDates(value as Date, 180)).toThrow('Invalid retention reference date');
  });
});
