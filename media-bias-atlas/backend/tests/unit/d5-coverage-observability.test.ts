import { describe, expect, it, vi } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { AIObservabilityService, AiRunStatus } from '../../src/infrastructure/observability/ai-observability.service';
function setup() { const query = vi.fn().mockResolvedValue([]), execute = vi.fn().mockResolvedValue(1); return { query, execute, service: new AIObservabilityService({ $queryRaw: query, $executeRaw: execute } as unknown as PrismaClient, {}) }; }
const from = new Date('2026-01-01T00:00:00Z'), to = new Date('2026-02-01T00:00:00Z');
const filters = { module: 'MBA', operationKey: 'bias', provider: 'fixture', model: 'm', status: AiRunStatus.FAILED, requestId: 'request', correlationId: 'correlation', entityType: 'article', entityId: "id' OR TRUE --", from, to };
describe('administrative observability aggregates and bound filters', () => {
    it('returns an explicit empty overview without inventing latency', async () => { const x = setup(); const result = await x.service.getOverview(); expect(result.filters).toEqual({ from: null, to: null }); expect(result.totals).toEqual({ runs: 0, promptTokens: 0, completionTokens: 0, totalTokens: 0, estimatedCostMicrosEur: '0', avgLatencyMs: null, tokenizedRuns: 0, costedRuns: 0, latencyRuns: 0 }); expect(result.recentErrors).toEqual([]); });
    it('aggregates reported usage, serializes money and retains unknown provider values', async () => {
        const x = setup();
        const error = { id: 'r', module: 'MBA', operationKey: 'bias', status: 'FAILED', provider: null, model: null, requestId: 'request', correlationId: 'corr', errorCode: 'fixture', errorMessage: null, createdAt: from };
        x.query.mockResolvedValueOnce([{ runs: 3, promptTokens: 10, completionTokens: 5, totalTokens: 15, estimatedCostMicrosEur: 7n, avgLatencyMs: 20, tokenizedRuns: 2, costedRuns: 2, latencyRuns: 3 }]).mockResolvedValueOnce([{ status: 'COMPLETED', runs: 2 }]).mockResolvedValueOnce([{ module: 'MBA', runs: 3, totalTokens: null, estimatedCostMicrosEur: null }]).mockResolvedValueOnce([{ operationKey: 'bias', runs: 3, totalTokens: 15, estimatedCostMicrosEur: 7n }]).mockResolvedValueOnce([{ provider: null, model: null, runs: 1, totalTokens: null, estimatedCostMicrosEur: null }]).mockResolvedValueOnce([error]);
        const result = await x.service.getOverview(filters);
        expect(result.filters).toEqual({ from: from.toISOString(), to: to.toISOString() });
        expect(result.totals.estimatedCostMicrosEur).toBe('7');
        expect(result.byModule[0]).toMatchObject({ totalTokens: 0, estimatedCostMicrosEur: '0' });
        expect(result.byOperation[0].totalTokens).toBe(15);
        expect(result.byProviderModel[0]).toMatchObject({ provider: null, model: null, totalTokens: 0 });
        expect(result.recentErrors).toEqual([error]);
        for (const [sql] of x.query.mock.calls) {
            expect(sql.values).toContain(filters.entityId);
            expect(sql.sql).not.toContain(filters.entityId);
            expect(sql.values).toContain(from);
            expect(sql.values).toContain(to);
        }
        expect(x.query.mock.calls[5][0].sql).toContain('LIMIT 10');
    });
    it('normalizes nullable counters in an existing totals row', async () => { const x = setup(); x.query.mockResolvedValueOnce([{ runs: 1, promptTokens: null, completionTokens: null, totalTokens: null, estimatedCostMicrosEur: null, avgLatencyMs: null, tokenizedRuns: null, costedRuns: null, latencyRuns: null }]); const result = await x.service.getOverview(); expect(result.totals.totalTokens).toBe(0); expect(result.totals.estimatedCostMicrosEur).toBe('0'); expect(result.totals.costedRuns).toBe(0); });
    it('paginates runs and maps nullable joined prompt metadata safely', async () => {
        const x = setup();
        x.query.mockResolvedValueOnce([{ total: 202 }]).mockResolvedValueOnce([{ id: 'a', module: 'MBA', estimatedCostMicrosEur: 9n, promptVersionId: 'p', promptVersionModule: 'MBA', promptVersionKey: 'bias', promptVersion: 'v1', promptTemplateHash: 'hash', promptSourceFile: 'bias.ts', promptIsActive: true }, { id: 'b', module: 'MBA', estimatedCostMicrosEur: null, promptVersionId: null }, { id: 'c', module: 'MBA', estimatedCostMicrosEur: 0n, promptVersionId: 'missing', promptVersionModule: null, promptVersionKey: null, promptVersion: null, promptTemplateHash: null, promptSourceFile: null, promptIsActive: null }]);
        const result = await x.service.listRuns({ ...filters, page: 3, pageSize: 150 });
        expect(result).toMatchObject({ page: 3, pageSize: 100, total: 202 });
        expect(result.runs[0]).toMatchObject({ estimatedCostMicrosEur: '9', promptVersion: { id: 'p', promptKey: 'bias', version: 'v1', isActive: true } });
        expect(result.runs[1]).toMatchObject({ estimatedCostMicrosEur: null, promptVersion: null });
        expect(result.runs[2]).toMatchObject({ promptVersion: { module: 'MBA', promptKey: 'unknown', version: 'unknown', templateHash: 'unknown', sourceFile: 'unknown', isActive: false } });
        expect(x.query.mock.calls[1][0].values.slice(-2)).toEqual([200, 100]);
    });
    it('defaults invalid pagination and handles empty run counts', async () => { const x = setup(); expect(await x.service.listRuns({ page: -1, pageSize: 0 })).toEqual({ page: 1, pageSize: 20, total: 0, runs: [] }); });
    it('lists prompt usage while binding all supplied prompt filters', async () => { const x = setup(); const row = { id: 'p', module: 'MBA', promptKey: 'bias', version: 'v1', templateHash: 'hash', sourceFile: 'bias.ts', isActive: false, createdAt: from, updatedAt: to, runs: 2, lastUsedAt: to }; x.query.mockResolvedValueOnce([{ total: 1 }]).mockResolvedValueOnce([row]); const result = await x.service.listPromptVersions({ module: 'MBA', promptKey: 'bias', isActive: false, page: 2, pageSize: 200 }); expect(result).toEqual({ page: 2, pageSize: 100, total: 1, promptVersions: [row] }); expect(x.query.mock.calls[1][0].values).toEqual(['MBA', 'bias', false, 100, 100]); });
    it('supports an empty prompt listing without manufacturing a last-used date', async () => { const x = setup(); expect(await x.service.listPromptVersions()).toEqual({ page: 1, pageSize: 20, total: 0, promptVersions: [] }); });
    it('compares all dimensions with averages based only on observed counters', async () => { const x = setup(); x.query.mockImplementation(async (sql) => [{ value: sql.sql.includes('GROUP BY r."module"') ? 'MBA' : 'group', runs: 4, errorRuns: 1, tokenizedRuns: 2, costedRuns: 2, latencyRuns: 2, totalTokens: 11, estimatedCostMicrosEur: '9', totalLatencyMs: 21.9 }]); const result = await x.service.getComparison(filters); expect(result.filters).toEqual({ from: from.toISOString(), to: to.toISOString() }); for (const rows of [result.byModule, result.byOperation, result.byProvider, result.byModel])
        expect(rows[0]).toMatchObject({ runs: 4, errorRate: 0.25, totalTokens: 11, estimatedCostMicrosEur: '9', totalLatencyMs: '21', avgTokens: 6, avgCostMicrosEur: '4', avgLatencyMs: 10 }); expect(result.byModule[0].module).toBe('MBA'); for (const [sql] of x.query.mock.calls) {
        expect(sql.values).toContain(filters.entityId);
        expect(sql.sql).not.toContain(filters.entityId);
    } });
    it('unknown or zero-sample comparison metrics stay unknown instead of dividing by zero', async () => { const x = setup(); x.query.mockResolvedValue([{ value: null, runs: 0, errorRuns: 0, tokenizedRuns: 0, costedRuns: 0, latencyRuns: 0, totalTokens: null, estimatedCostMicrosEur: null, totalLatencyMs: undefined }]); const result = await x.service.getComparison(); expect(result.filters).toEqual({ from: null, to: null }); expect(result.byModel[0]).toMatchObject({ model: null, errorRate: 0, avgTokens: null, avgCostMicrosEur: null, avgLatencyMs: null, totalLatencyMs: '0', estimatedCostMicrosEur: '0' }); });
    it('serializes bigint costs and exact elapsed sums without precision loss', async () => { const x = setup(); x.query.mockResolvedValue([{ value: 'm', runs: 1, errorRuns: 0, tokenizedRuns: 1, costedRuns: 1, latencyRuns: 1, totalTokens: 1, estimatedCostMicrosEur: 9007199254740993n, totalLatencyMs: 5n }]); expect((await x.service.getComparison()).byModel[0].estimatedCostMicrosEur).toBe('9007199254740993'); });
    it('sanitizes payload structure, bounded arrays, nested depth and sensitive fields before persistence', async () => {
        const x = setup();
        await x.service.startRun({ module: 'MBA', operationKey: 'bias', requestId: 'r', correlationId: 'c', provider: 'fixture', model: 'm', status: AiRunStatus.PENDING, promptVersionId: 'p', endpoint: '/fixture', userId: 'fixture-user', entityType: 'article', entityId: 'a', metadataJson: { content: 'private-content', response: { raw: 'private' }, safe: '  safe  text  ', large: 'x'.repeat(501), array: Array.from({ length: 25 }, (_, i) => i), number: Infinity, big: 12n, flag: true, nil: null, missing: undefined, nested: { a: { b: { c: { private: 'deep' } } } }, other: Symbol('fixture') }, debugPayloadJson: { body: ['private'] } });
        const sql = x.execute.mock.calls[0][0], strings = sql.values.filter((value: unknown) => typeof value === 'string') as string[];
        const metadata = JSON.parse(strings.find(value => value.startsWith('{"content"'))!);
        expect(metadata.content).toBe('[REDACTED]');
        expect(metadata.response).toBe('[REDACTED]');
        expect(metadata.safe).toBe('safe text');
        expect(metadata.array).toHaveLength(20);
        expect(metadata.number).toBe(0);
        expect(metadata.big).toBe('12');
        expect(metadata.flag).toBe(true);
        expect(metadata.nil).toBe('null');
        expect(metadata).not.toHaveProperty('missing');
        expect(metadata.large).toContain('[TRUNCATED]');
        expect(JSON.stringify(metadata)).not.toContain('deep');
        expect(strings.join(' ')).not.toContain('private-content');
    });
    it('does not persist a non-object top-level metadata payload', async () => { const x = setup(); await x.service.startRun({ module: 'MBA', operationKey: 'bias', requestId: 'r', correlationId: 'c', metadataJson: [] as unknown as Record<string, unknown> }); expect(x.execute.mock.calls[0][0].values).not.toContain('[]'); });
    it('normalizes invalid usage and bounded error fields before updating a failed operation', async () => { const x = setup(); await x.service.failRun({ runId: 'run', status: AiRunStatus.TIMEOUT, errorCode: 'x'.repeat(121), errorMessage: 'y'.repeat(601), promptTokens: -1, completionTokens: 2.9, totalTokens: NaN, latencyMs: Infinity }); const values = x.execute.mock.calls[0][0].values; expect(values).toContain('x'.repeat(120) + '...[TRUNCATED]'); expect(values).toContain('y'.repeat(600) + '...[TRUNCATED]'); expect(values).toContain(2); expect(values).not.toContain(-1); expect(values).not.toContain(Infinity); });
    it('ignores whitespace-only optional errors and completes runs with explicit usage', async () => { const x = setup(); await x.service.failRun({ runId: 'r', errorCode: '  ', errorMessage: '\t\n' }); await x.service.completeRun({ runId: 'r', status: AiRunStatus.COMPLETED, promptTokens: 2, completionTokens: 3, totalTokens: 5, estimatedCostMicrosEur: 8n, latencyMs: 9, completedAt: to }); expect(x.execute.mock.calls[1][0].values).toContain(8n); expect(x.execute.mock.calls[1][0].values).toContain(to); });
    it('settlement database outages do not replace the primary operation outcome', async () => { const x = setup(); x.execute.mockRejectedValue(new Error('DB unavailable')); await expect(x.service.completeRun({ runId: 'run' })).resolves.toBeUndefined(); await expect(x.service.failRun({ runId: 'run' })).resolves.toBeUndefined(); });
});
