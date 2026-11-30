import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHash, randomUUID } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import guard from '../../../tests/harness/database-guard.cjs';
import { AIObservabilityService } from '../../src/infrastructure/observability/ai-observability.service';
const maintenance = require('../../../tools/ops/retention-maintenance.cjs');

// No development defaults: only the module's explicit disposable loopback database.
const databaseUrl = guard.requireIntegrationDatabase({ module: 'verity', env: process.env });
const adapter = new PrismaPg({ connectionString: databaseUrl });
const prisma = new PrismaClient({ adapter });
const service = new AIObservabilityService(prisma, {});
const ids = Array.from({ length: 4 }, () => randomUUID());
const operationKey = 'retention-fixture-' + randomUUID();
const reference = new Date('2026-11-13T12:00:00.000Z');
const cutoff = new Date(reference.getTime() - 180 * 86400000);
const expired = new Date(reference.getTime() - 1);
const recent = new Date(reference.getTime() - 86400000);
const where = { id: { in: ids } };
const fixtureRows = () => prisma.aiOperationRun.findMany({ where, orderBy: { id: 'asc' } });
const hash = (value: unknown) => createHash('sha256')
  .update(JSON.stringify(value, (_, v) => typeof v === 'bigint' ? v.toString() : v)).digest('hex');

// Enforcement is intentionally global. Refuse a database with pre-existing runs;
// run this suite serially on a newly migrated disposable database, never production.
describe('verity real PostgreSQL retention preview and enforcement', () => {
  beforeAll(async () => {
    expect(await prisma.aiOperationRun.count(), 'requires a new database without existing AI runs').toBe(0);
    await prisma.aiOperationRun.createMany({ data: ids.map((id, index) => ({
      id, module: 'verity', operationKey,
      requestId: 'request-' + id, correlationId: 'correlation-' + id,
      metadataJson: { fixture: true, index },
      debugPayloadJson: index === 3 ? Prisma.DbNull : { synthetic: true, fixtureIndex: index },
      createdAt: index === 0 ? new Date(cutoff.getTime() - 1) : index === 1 ? cutoff : recent,
      debugPayloadExpiresAt: index === 3 ? null : index === 2 ? reference : expired,
    })) });
  });

  afterAll(async () => {
    try { await prisma.aiOperationRun.deleteMany({ where }); }
    finally { await prisma.$disconnect(); }
  });

  it('previews without writes, deletes one old run, scrubs one expired payload and is idempotent', async () => {
    expect(service.getRetentionPolicy()).toEqual({ runRetentionDays: 180, debugPayloadRetentionDays: 30 });
    expect(new AIObservabilityService(prisma, {
      VERITY_AI_RUN_RETENTION_DAYS: '10', VERITY_AI_DEBUG_RETENTION_DAYS: '2',
    }).getRetentionPolicy()).toEqual({ runRetentionDays: 10, debugPayloadRetentionDays: 2 });
    const before = await fixtureRows();
    expect(before).toHaveLength(4);
    const beforeHash = hash(before);
    const referenceMillis = reference.getTime();
    expect(await service.previewRetentionPolicies(reference)).toEqual({
      deletableRuns: 1, scrubbableDebugPayloads: 1,
      runRetentionCutoff: cutoff, referenceDate: reference,
    });
    expect(reference.getTime()).toBe(referenceMillis);
    const afterPreview = await fixtureRows();
    expect(afterPreview).toEqual(before);
    expect(hash(afterPreview)).toBe(beforeHash);

    const endpoint = new URL(databaseUrl).host;
    const previewInput = maintenance.parseArgs(['preview', 'verity', '--target', 'disposable-verity',
      '--endpoint', endpoint, '--database', 'verity_news_integration_test', '--reference', reference.toISOString()],
    { RETENTION_DATABASE_URL: databaseUrl });
    const connection = { service, prisma: { $disconnect: async () => {} } };
    const summary = await maintenance.run(previewInput, { makeService: async () => connection });
    expect(summary).toMatchObject({ deletableRuns: 1, scrubbableDebugPayloads: 1 });
    expect(hash(await fixtureRows())).toBe(beforeHash);
    const applyInput = maintenance.parseArgs(['apply', 'verity', '--target', 'disposable-verity',
      '--endpoint', endpoint, '--database', 'verity_news_integration_test', '--reference', reference.toISOString(),
      '--preview-id', summary.previewId, '--approval', 'disposable-test', '--backup-id', 'disposable-fixture',
      '--operator', 'integration-test'], { RETENTION_DATABASE_URL: databaseUrl, RETENTION_ALLOW_APPLY: '1' });
    expect(await maintenance.run(applyInput, { makeService: async () => connection })).toMatchObject({
      deletedRuns: 1, scrubbedDebugPayloads: 1,
    });
    const after = await fixtureRows();
    expect(after).toHaveLength(3);
    expect(after.find(row => row.id === ids[0])).toBeUndefined();
    const scrubbed = after.find(row => row.id === ids[1])!;
    const original = before.find(row => row.id === ids[1])!;
    expect(scrubbed.debugPayloadJson).toBeNull();
    expect(scrubbed.debugPayloadExpiresAt).toBeNull();
    const { debugPayloadJson: _a, debugPayloadExpiresAt: _b, updatedAt: _c, ...kept } = scrubbed;
    const { debugPayloadJson: _d, debugPayloadExpiresAt: _e, updatedAt: _f, ...originalKept } = original;
    expect(kept).toEqual(originalKept);
    // Exclusive boundary: expiry exactly at reference and SQL-null payload survive unchanged.
    for (const id of [ids[2], ids[3]]) {
      expect(after.find(row => row.id === id)).toEqual(before.find(row => row.id === id));
    }
    const settledHash = hash(after);
    expect(await service.previewRetentionPolicies(reference)).toEqual({
      deletableRuns: 0, scrubbableDebugPayloads: 0,
      runRetentionCutoff: cutoff, referenceDate: reference,
    });
    expect(await service.enforceRetentionPolicies(reference)).toEqual({ deletedRuns: 0, scrubbedDebugPayloads: 0 });
    expect(hash(await fixtureRows())).toBe(settledHash);
  });
});
