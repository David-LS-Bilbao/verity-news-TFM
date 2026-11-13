import { describe, expect, it, vi } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { TokenAndCostService } from '../../src/infrastructure/observability/token-and-cost.service';
function setup() { const query = vi.fn().mockResolvedValue([]), execute = vi.fn().mockResolvedValue(1); const transaction = vi.fn().mockImplementation(async (fn) => fn({ $executeRaw: execute })); return { query, execute, transaction, service: new TokenAndCostService({ $queryRaw: query, $executeRaw: execute, $transaction: transaction } as unknown as PrismaClient) }; }
describe('priced usage and catalog lifecycle', () => {
    it('rounds actual token cost in integer microeuros using the price valid at observation time', async () => { const x = setup(); x.query.mockResolvedValue([{ id: 'price', currency: 'EUR', inputCostMicrosPer1M: 100000n, outputCostMicrosPer1M: 400000n }]); const observedAt = new Date('2026-06-20T00:00:00Z'); expect(await x.service.estimateCostMicrosEur({ provider: 'google', model: 'test-model', promptTokens: 12.9, completionTokens: 7.9, observedAt })).toEqual({ estimatedCostMicrosEur: 4n, pricingId: 'price', currency: 'EUR' }); const sql = x.query.mock.calls[0][0]; expect(sql.values).toEqual(['google', 'test-model', observedAt, observedAt]); expect(sql.sql).toContain('"valid_from" <='); expect(sql.sql).toContain('"valid_to" >='); });
    it('does not pretend a missing tariff has a known zero cost', async () => { const x = setup(); expect(await x.service.estimateCostMicrosEur({ provider: 'missing', model: 'unknown', promptTokens: 10 })).toEqual({ estimatedCostMicrosEur: null, pricingId: null, currency: null }); });
    it.each([undefined, null, 0, -1, NaN, Infinity])('does not query pricing when neither token counter contributes %s', async (count) => { const x = setup(); expect(await x.service.estimateCostMicrosEur({ provider: 'fixture', model: 'test', promptTokens: count, completionTokens: count })).toEqual({ estimatedCostMicrosEur: 0n, pricingId: null, currency: 'EUR' }); expect(x.query).not.toHaveBeenCalled(); });
    it('closes the previous active interval before inserting its replacement in one transaction', async () => { const x = setup(), validFrom = new Date('2026-07-01T00:00:00Z'); await x.service.upsertModelPricing({ provider: 'fixture', model: 'm', inputCostMicrosPer1M: 5n, outputCostMicrosPer1M: 8n, validFrom }); expect(x.transaction).toHaveBeenCalledOnce(); expect(x.execute).toHaveBeenCalledTimes(2); expect(x.execute.mock.calls[0][0].sql).toContain('UPDATE'); expect(x.execute.mock.calls[0][0].values).toEqual([validFrom, 'fixture', 'm']); expect(x.execute.mock.calls[1][0].values).toEqual([expect.any(String), 'fixture', 'm', 'EUR', 5n, 8n, true, validFrom, null]); });
    it('an inactive historical price does not close the current interval', async () => { const x = setup(), validFrom = new Date('2026-01-01'), validTo = new Date('2026-02-01'); await x.service.upsertModelPricing({ provider: 'fixture', model: 'm', currency: 'EUR', inputCostMicrosPer1M: 1n, outputCostMicrosPer1M: 2n, validFrom, validTo, isActive: false }); expect(x.execute).toHaveBeenCalledOnce(); expect(x.execute.mock.calls[0][0].values).toContain(false); expect(x.execute.mock.calls[0][0].values).toContain(validTo); });
    it('leaves an already initialized default catalog untouched', async () => { const x = setup(); x.query.mockResolvedValue([{ id: 'existing' }]); await x.service.ensureDefaultPricingCatalog(); expect(x.query).toHaveBeenCalledTimes(2); expect(x.execute).not.toHaveBeenCalled(); });
    it('creates only the absent default provider entries and supports the default observation date', async () => { const x = setup(); x.query.mockResolvedValueOnce([{ id: 'existing' }]).mockResolvedValueOnce([]); await x.service.ensureDefaultPricingCatalog(); expect(x.execute).toHaveBeenCalledOnce(); expect(x.execute.mock.calls[0][0].values).toContain('google'); expect(x.execute.mock.calls[0][0].values).toContain(285000n); x.query.mockResolvedValue([{ id: 'p', currency: 'EUR', inputCostMicrosPer1M: 1n, outputCostMicrosPer1M: 1n }]); expect((await x.service.estimateCostMicrosEur({ provider: 'g', model: 'm', completionTokens: 1 })).pricingId).toBe('p'); expect(x.query.mock.calls.at(-1)![0].values).toContainEqual(expect.any(Date)); });
    it('an undated replacement starts at execution time rather than rewriting historical validity', async () => {
        vi.useFakeTimers();
        const now = new Date('2026-07-02T12:00:00.000Z');
        vi.setSystemTime(now);
        try {
            const x = setup();
            await x.service.upsertModelPricing({ provider: 'fixture', model: 'm', inputCostMicrosPer1M: 5n, outputCostMicrosPer1M: 8n });
            expect(x.execute.mock.calls[0][0].values[0]).toEqual(now);
            expect(x.execute.mock.calls[1][0].values).toContainEqual(now);
        } finally { vi.useRealTimers(); }
    });

});
