import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TokenAndCostService } from './token-and-cost.service';

function fixture() {
  const prisma = { $queryRaw: vi.fn(), $executeRaw: vi.fn().mockResolvedValue(1), $transaction: vi.fn() };
  prisma.$transaction.mockImplementation(async (action: (tx: typeof prisma) => unknown) => action(prisma));
  return { prisma, service: new TokenAndCostService(prisma as never) };
}

const corrected = { id: 'gemini-price-2026-11-14', currency: 'EUR',
  inputCostMicrosPer1M: 285_000n, outputCostMicrosPer1M: 2_375_000n };

beforeEach(() => vi.clearAllMocks());

describe('MBA versioned model pricing', () => {
  it.each([
    { prompt: 1_000_000, output: 1_000_000, micros: 2_660_000n },
    { prompt: 1_000_000, output: 0, micros: 285_000n },
    { prompt: 0, output: 1_000_000, micros: 2_375_000n },
    { prompt: 5000, output: 500, micros: 2613n },
    { prompt: 1.9, output: 2.1, micros: 5n },
  ])('charges the current persisted version accurately for $prompt/$output', async ({ prompt, output, micros }) => {
    const x = fixture(); x.prisma.$queryRaw.mockResolvedValue([corrected]);
    const observedAt = new Date('2026-11-14T12:00:00Z');
    expect(await x.service.estimateCostMicrosEur({ provider: 'gemini', model: 'gemini-2.5-flash',
      promptTokens: prompt, completionTokens: output, observedAt })).toEqual({
      estimatedCostMicrosEur: micros, pricingId: corrected.id, currency: 'EUR',
    });
    const query = x.prisma.$queryRaw.mock.calls[0][0];
    expect(query.values).toEqual(['gemini', 'gemini-2.5-flash', observedAt, observedAt]);
    expect(query.sql).toMatch(/"is_active" = true/);
    expect(x.prisma.$executeRaw).not.toHaveBeenCalled();
  });

  it('returns unknown cost when no effective persisted pricing version is available', async () => {
    const x = fixture(); x.prisma.$queryRaw.mockResolvedValue([]);
    expect(await x.service.estimateCostMicrosEur({ provider: 'gemini', model: 'gemini-2.5-flash', promptTokens: 1 })).toEqual({
      estimatedCostMicrosEur: null, pricingId: null, currency: null,
    });
    expect(x.prisma.$queryRaw.mock.calls[0][0].values[2]).toBeInstanceOf(Date);
  });

  it.each([undefined, null, 0, -1, NaN, Infinity])('does not query pricing or invent usage for absent/non-positive counters %s', async value => {
    const x = fixture();
    expect(await x.service.estimateCostMicrosEur({ provider: 'gemini', model: 'gemini-2.5-flash',
      promptTokens: value, completionTokens: value })).toEqual({ estimatedCostMicrosEur: 0n, pricingId: null, currency: 'EUR' });
    expect(x.prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('seeds both missing Gemini provider aliases with the verified rates only', async () => {
    const x = fixture(); x.prisma.$queryRaw.mockResolvedValue([]);
    await x.service.ensureDefaultPricingCatalog();
    expect(x.prisma.$executeRaw).toHaveBeenCalledTimes(2);
    const values = x.prisma.$executeRaw.mock.calls.map(call => call[0].values);
    expect(values.map(row => row[1])).toEqual(['gemini', 'google']);
    for (const row of values) expect(row.slice(2)).toEqual(['gemini-2.5-flash', 'EUR', 285_000n, 2_375_000n]);
  });

  it('does not replace existing active DB prices when the source fallback changes', async () => {
    const x = fixture(); x.prisma.$queryRaw.mockResolvedValue([{ id: 'older-persisted-price' }]);
    await x.service.ensureDefaultPricingCatalog();
    expect(x.prisma.$executeRaw).not.toHaveBeenCalled();
    expect(x.prisma.$transaction).not.toHaveBeenCalled();
  });

  it('creates an explicitly effective new version while retaining the old row and rates', async () => {
    const x = fixture(), effectiveAt = new Date('2026-11-14T12:00:00Z'), validTo = new Date('2026-12-01T00:00:00Z');
    await x.service.upsertModelPricing({ provider: 'gemini', model: 'gemini-2.5-flash', currency: 'EUR',
      inputCostMicrosPer1M: 285_000n, outputCostMicrosPer1M: 2_375_000n, validFrom: effectiveAt, validTo, isActive: true });
    expect(x.prisma.$transaction).toHaveBeenCalledOnce();
    expect(x.prisma.$executeRaw).toHaveBeenCalledTimes(2);
    const update = x.prisma.$executeRaw.mock.calls[0][0], insert = x.prisma.$executeRaw.mock.calls[1][0];
    expect(update.sql).toMatch(/UPDATE "ai_model_pricing"/);
    expect(update.sql).not.toMatch(/SET[\s\S]*input_cost_micros_per_1m/);
    expect(update.values).toEqual([effectiveAt, 'gemini', 'gemini-2.5-flash']);
    expect(insert.values.slice(1)).toEqual(['gemini', 'gemini-2.5-flash', 'EUR', 285_000n, 2_375_000n, true, effectiveAt, validTo]);
  });

  it('preserves existing defaults for currency, active flag and effective timestamps', async () => {
    const x = fixture();
    await x.service.upsertModelPricing({ provider: 'google', model: 'gemini-2.5-flash',
      inputCostMicrosPer1M: 285_000n, outputCostMicrosPer1M: 2_375_000n });
    const values = x.prisma.$executeRaw.mock.calls[1][0].values;
    expect(values[3]).toBe('EUR'); expect(values[6]).toBe(true); expect(values[7]).toBeInstanceOf(Date); expect(values[8]).toBeNull();
  });

  it('can insert an inactive historical version without retiring active rows', async () => {
    const x = fixture(), start = new Date('2026-01-01'), end = new Date('2026-02-01');
    await x.service.upsertModelPricing({ provider: 'gemini', model: 'gemini-2.5-flash', currency: 'USD',
      inputCostMicrosPer1M: 71_250n, outputCostMicrosPer1M: 285_000n, validFrom: start, validTo: end, isActive: false });
    expect(x.prisma.$executeRaw).toHaveBeenCalledOnce();
    expect(x.prisma.$executeRaw.mock.calls[0][0].values.slice(1)).toEqual(['gemini', 'gemini-2.5-flash', 'USD', 71_250n, 285_000n, false, start, end]);
  });
});
