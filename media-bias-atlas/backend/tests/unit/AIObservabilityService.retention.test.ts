import { describe, expect, it, vi } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { AIObservabilityService } from '../../src/infrastructure/observability/ai-observability.service';
const env = { MBA_AI_RUN_RETENTION_DAYS: '10', MBA_AI_DEBUG_RETENTION_DAYS: '2' };
const reference = new Date('2026-06-30T12:00:00.000Z');
function setup() {
  const query = vi.fn().mockResolvedValue([{ deletableRuns: 2, scrubbableDebugPayloads: 3 }]);
  const execute = vi.fn().mockResolvedValue(1);
  const transaction = vi.fn().mockImplementation(async action => typeof action === 'function' ? action({ $queryRaw: query }) : Promise.all(action));
  const prisma = { $queryRaw: query, $executeRaw: execute, $transaction: transaction };
  return { service: new AIObservabilityService(prisma as unknown as PrismaClient, env), query, execute, transaction };
}
describe('MBA retention preview and execution boundaries', () => {
  it('previews only counts and cutoffs with a single read-only count snapshot', async () => {
    const x = setup();
    expect(await x.service.previewRetentionPolicies(reference)).toEqual({ deletableRuns: 2, scrubbableDebugPayloads: 3, referenceDate: reference, runRetentionCutoff: new Date('2026-06-20T12:00:00.000Z') });
    expect(x.transaction).toHaveBeenCalledOnce(); expect(x.query).toHaveBeenCalledOnce(); expect(x.execute).not.toHaveBeenCalled();
    const sql = x.query.mock.calls[0][0];
    expect(sql.sql).toContain('COUNT(*) FILTER'); expect(sql.sql).not.toMatch(/DELETE|UPDATE|INSERT/);
    expect(sql.sql).toContain('"created_at" >='); expect(sql.sql).toContain('"debug_payload_expires_at" <');
    expect(sql.values).toEqual([new Date('2026-06-20T12:00:00.000Z'), reference, new Date('2026-06-20T12:00:00.000Z')]);
  });
  it('keeps delete/scrub predicates aligned and excludes rows already deleted from scrubbing', async () => {
    const x = setup(); expect(await x.service.enforceRetentionPolicies(reference)).toEqual({ deletedRuns: 1, scrubbedDebugPayloads: 1 });
    expect(x.execute).toHaveBeenCalledTimes(2);
    const deletion = x.execute.mock.calls[0][0], scrub = x.execute.mock.calls[1][0];
    expect(deletion.sql).toContain('"created_at" <'); expect(deletion.values).toEqual([new Date('2026-06-20T12:00:00.000Z')]);
    expect(scrub.sql).toContain('"created_at" >='); expect(scrub.sql).toContain('"debug_payload_expires_at" <');
    expect(scrub.values).toEqual([reference, new Date('2026-06-20T12:00:00.000Z')]);
    expect(scrub.sql).not.toContain('created_at" <');
  });
  it('validates reference dates before invoking Prisma for preview or execution', async () => {
    const x = setup();
    await expect(x.service.previewRetentionPolicies(new Date('invalid'))).rejects.toThrow('Invalid retention reference date');
    await expect(x.service.enforceRetentionPolicies(new Date('invalid'))).rejects.toThrow('Invalid retention reference date');
    expect(x.query).not.toHaveBeenCalled(); expect(x.execute).not.toHaveBeenCalled(); expect(x.transaction).not.toHaveBeenCalled();
  });
  it('returns copies of policy and does not follow environment changes after construction', () => {
    const x = setup(); const p = x.service.getRetentionPolicy(); p.runRetentionDays = 1;
    expect(x.service.getRetentionPolicy()).toEqual({ runRetentionDays: 10, debugPayloadRetentionDays: 2 });
  });
  it('rejects malformed preview counts rather than presenting a successful plan', async () => {
    const x = setup(); for (const rows of [[], [{ deletableRuns: -1, scrubbableDebugPayloads: 2 }], [{ deletableRuns: '2', scrubbableDebugPayloads: 2 }]]) {
      x.query.mockResolvedValueOnce(rows);
      await expect(x.service.previewRetentionPolicies(reference)).rejects.toThrow('Invalid retention preview counts');
    }
    expect(x.execute).not.toHaveBeenCalled();
  });
  it('sets only new debug payload expirations from configured policy without retroactive writes', async () => {
    vi.useFakeTimers(); vi.setSystemTime(reference);
    try {
      const x = setup();
      await x.service.startRun({ module: 'MBA', operationKey: 'fixture', requestId: 'request', correlationId: 'correlation', debugPayloadJson: { safe: true } });
      const insert = x.execute.mock.calls[0][0];
      expect(insert.values).toContainEqual(new Date('2026-07-02T12:00:00.000Z')); expect(x.execute).toHaveBeenCalledOnce();
      await x.service.completeRun({ runId: 'fixture', debugPayloadJson: { safe: true } });
      await x.service.failRun({ runId: 'fixture', debugPayloadJson: { safe: true } });
      for (const call of x.execute.mock.calls) expect(call[0].values).toContainEqual(new Date('2026-07-02T12:00:00.000Z'));
    } finally { vi.useRealTimers(); }
  });
});
