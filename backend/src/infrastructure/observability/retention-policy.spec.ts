import { describe, expect, it } from 'vitest';
import { readRetentionPolicy } from './retention-policy';
describe('bounded AI retention configuration', () => {
  it('preserves defaults and freezes the snapshot', () => {
    const value = readRetentionPolicy({});
    expect(value).toEqual({ runRetentionDays: 180, debugPayloadRetentionDays: 30 });
    expect(Object.isFrozen(value)).toBe(true);
  });
  it('accepts bounded shorter periods and snapshots the environment', () => {
    const env = { VERITY_AI_RUN_RETENTION_DAYS: '10', VERITY_AI_DEBUG_RETENTION_DAYS: '2' };
    const value = readRetentionPolicy(env); env.VERITY_AI_RUN_RETENTION_DAYS = '180';
    expect(value).toEqual({ runRetentionDays: 10, debugPayloadRetentionDays: 2 });
    expect(readRetentionPolicy({ VERITY_AI_RUN_RETENTION_DAYS: '1', VERITY_AI_DEBUG_RETENTION_DAYS: '1' })).toEqual({ runRetentionDays: 1, debugPayloadRetentionDays: 1 });
  });
  it.each(['', ' ', '0', '-1', '1.5', '01', '1e2', 'Infinity', 'NaN', 'private-setting', '181'])('rejects invalid run period %j without echoing it', value => {
    expect(() => readRetentionPolicy({ VERITY_AI_RUN_RETENTION_DAYS: value })).toThrow('Invalid AI retention policy');
  });
  it.each(['', ' ', '0', '-1', '1.5', '01', '1e1', 'Infinity', 'NaN', '31'])('rejects invalid debug period %j', value => {
    expect(() => readRetentionPolicy({ VERITY_AI_DEBUG_RETENTION_DAYS: value })).toThrow('Invalid AI retention policy');
  });
  it('rejects debug longer than run retention', () => {
    expect(() => readRetentionPolicy({ VERITY_AI_RUN_RETENTION_DAYS: '10' })).toThrow('Invalid AI retention policy');
    expect(() => readRetentionPolicy({ VERITY_AI_RUN_RETENTION_DAYS: '10', VERITY_AI_DEBUG_RETENTION_DAYS: '11' })).toThrow('Invalid AI retention policy');
  });
});

it('rejects line terminators instead of treating them as canonical numeric settings', () => {
  for (const ending of ['\n','\r\n']) {
    expect(() => readRetentionPolicy({ VERITY_AI_RUN_RETENTION_DAYS: '180' + ending })).toThrow('Invalid AI retention policy');
    expect(() => readRetentionPolicy({ VERITY_AI_DEBUG_RETENTION_DAYS: '1' + ending })).toThrow('Invalid AI retention policy');
  }
});
