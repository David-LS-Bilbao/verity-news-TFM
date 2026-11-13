import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { AiRunStatus, Prisma } from '@prisma/client';
import { AIObservabilityService } from './ai-observability.service';

describe('AIObservabilityService', () => {
  const prismaMock = {
    aiOperationRun: {
      create: vi.fn(),
      update: vi.fn(),
      deleteMany: vi.fn(),
      updateMany: vi.fn(),
      aggregate: vi.fn(),
      groupBy: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
    },
    $transaction: vi.fn(),
  } as any;

  let service: AIObservabilityService;

  beforeEach(() => {
    Object.values(prismaMock.aiOperationRun).forEach((mockFn: any) => mockFn.mockReset());
    prismaMock.$transaction.mockReset();
    service = new AIObservabilityService(prismaMock);
  });

  afterEach(() => vi.useRealTimers());

  it('creates a run and redacts sensitive metadata/debug payload keys', async () => {
    prismaMock.aiOperationRun.create.mockResolvedValue({ id: 'run-1' });

    const runId = await service.startRun({
      module: 'verity',
      operationKey: 'article_analysis',
      provider: 'google',
      model: 'gemini-2.5-flash',
      requestId: 'req-1',
      correlationId: 'corr-1',
      metadataJson: {
        promptKey: 'ANALYSIS_PROMPT',
        content: 'Texto sensible',
        safeValue: 'ok',
      },
      debugPayloadJson: {
        response: 'Respuesta completa sensible',
      },
    });

    expect(runId).toBe('run-1');
    expect(prismaMock.aiOperationRun.create).toHaveBeenCalledTimes(1);
    const createCall = prismaMock.aiOperationRun.create.mock.calls[0][0];
    const metadataJson = createCall.data.metadataJson as Record<string, unknown>;
    const debugPayloadJson = createCall.data.debugPayloadJson as Record<string, unknown>;

    expect(metadataJson.content).toBe('[REDACTED]');
    expect(metadataJson.safeValue).toBe('ok');
    expect(debugPayloadJson.response).toBe('[REDACTED]');
    expect(createCall.data.debugPayloadExpiresAt).toBeInstanceOf(Date);
  });

  it('marks failed run with safe error payload', async () => {
    prismaMock.aiOperationRun.update.mockResolvedValue({});

    await service.failRun({
      runId: 'run-2',
      status: AiRunStatus.TIMEOUT,
      errorCode: '504_TIMEOUT',
      errorMessage: 'Gateway timeout '.repeat(80),
    });

    expect(prismaMock.aiOperationRun.update).toHaveBeenCalledTimes(1);
    const updateCall = prismaMock.aiOperationRun.update.mock.calls[0][0];
    expect(updateCall.data.status).toBe(AiRunStatus.TIMEOUT);
    expect((updateCall.data.errorMessage as string).length).toBeLessThanOrEqual(615);
  });

  it('enforces retention by deleting old runs and scrubbing expired debug payloads', async () => {
    prismaMock.$transaction.mockResolvedValue([
      { count: 5 },
      { count: 3 },
    ]);

    const result = await service.enforceRetentionPolicies(new Date('2026-03-21T12:00:00.000Z'));

    expect(result).toEqual({
      deletedRuns: 5,
      scrubbedDebugPayloads: 3,
    });
    const updateManyCall = prismaMock.aiOperationRun.updateMany.mock.calls[0][0];
    expect(updateManyCall.data.debugPayloadJson).toBe(Prisma.JsonNull);
  });
  it('previews only counts with exclusive deletion and scrubbing boundaries', async () => {
    const reference = new Date('2026-11-13T12:00:00.000Z');
    const original = reference.getTime();
    const cutoff = new Date(reference); cutoff.setDate(cutoff.getDate() - 10);
    const configured = new AIObservabilityService(prismaMock, { VERITY_AI_RUN_RETENTION_DAYS: '10', VERITY_AI_DEBUG_RETENTION_DAYS: '2' });
    prismaMock.$transaction.mockResolvedValue([4, 2]);
    const result = await configured.previewRetentionPolicies(reference);
    expect(result).toEqual({ deletableRuns: 4, scrubbableDebugPayloads: 2, runRetentionCutoff: cutoff, referenceDate: reference });
    expect(prismaMock.aiOperationRun.count.mock.calls.map((args: unknown[]) => args[0])).toEqual([
      { where: { createdAt: { lt: cutoff } } },
      { where: { createdAt: { gte: cutoff }, debugPayloadExpiresAt: { lt: reference } } },
    ]);
    expect(prismaMock.$transaction.mock.calls[0][1]).toEqual({ isolationLevel: 'RepeatableRead' });
    for (const method of ['create', 'update', 'deleteMany', 'updateMany']) expect(prismaMock.aiOperationRun[method]).not.toHaveBeenCalled();
    expect(reference.getTime()).toBe(original); expect(result.referenceDate).not.toBe(reference);
  });
  it('uses matching filters for explicit enforcement without widening its scope', async () => {
    const reference = new Date('2026-11-13T12:00:00.000Z');
    prismaMock.$transaction.mockResolvedValueOnce([4, 2]);
    await service.previewRetentionPolicies(reference);
    const [deletion, scrub] = prismaMock.aiOperationRun.count.mock.calls.map((args: unknown[]) => args[0]);
    prismaMock.$transaction.mockResolvedValueOnce([{ count: 4 }, { count: 2 }]);
    expect(await service.enforceRetentionPolicies(reference)).toEqual({ deletedRuns: 4, scrubbedDebugPayloads: 2 });
    expect(prismaMock.aiOperationRun.deleteMany).toHaveBeenCalledWith(deletion);
    expect(prismaMock.aiOperationRun.updateMany).toHaveBeenCalledWith({ ...scrub, data: { debugPayloadJson: Prisma.JsonNull, debugPayloadExpiresAt: null } });
  });
  it.each([new Date('invalid'), new Date(-8640000000000000), '2026-11-13'])('rejects invalid reference %j before DB access', async reference => {
    await expect(service.previewRetentionPolicies(reference as Date)).rejects.toThrow('Invalid AI retention reference date');
    await expect(service.enforceRetentionPolicies(reference as Date)).rejects.toThrow('Invalid AI retention reference date');
    expect(prismaMock.$transaction).not.toHaveBeenCalled(); expect(prismaMock.aiOperationRun.count).not.toHaveBeenCalled();
    expect(prismaMock.aiOperationRun.deleteMany).not.toHaveBeenCalled(); expect(prismaMock.aiOperationRun.updateMany).not.toHaveBeenCalled();
  });
  it('sets only new debug expiries from a snapshotted policy without rewriting stored expiries', async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-13T12:00:00.000Z'));
    const env = { VERITY_AI_RUN_RETENTION_DAYS: '10', VERITY_AI_DEBUG_RETENTION_DAYS: '2' };
    const configured = new AIObservabilityService(prismaMock, env); env.VERITY_AI_DEBUG_RETENTION_DAYS = '30';
    prismaMock.aiOperationRun.create.mockResolvedValue({ id: 'run-new' });
    await configured.startRun({ module: 'verity', operationKey: 'fixture', requestId: 'req-fixture', correlationId: 'corr-fixture', debugPayloadJson: { safe: true } });
    const expiry = new Date(); expiry.setDate(expiry.getDate() + 2);
    expect(prismaMock.aiOperationRun.create.mock.calls[0][0].data.debugPayloadExpiresAt).toEqual(expiry);
    expect(configured.getRetentionPolicy()).toEqual({ runRetentionDays: 10, debugPayloadRetentionDays: 2 });
    const exposed = configured.getRetentionPolicy(); (exposed as { runRetentionDays: number }).runRetentionDays = 180;
    expect(configured.getRetentionPolicy().runRetentionDays).toBe(10);
    prismaMock.$transaction.mockResolvedValue([0, 0]); await configured.previewRetentionPolicies(new Date());
    const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 10);
    expect(prismaMock.aiOperationRun.count.mock.calls[1][0].where).toEqual({ createdAt: { gte: cutoff }, debugPayloadExpiresAt: { lt: new Date() } });
    expect(prismaMock.aiOperationRun.updateMany).not.toHaveBeenCalled();
  });

});
