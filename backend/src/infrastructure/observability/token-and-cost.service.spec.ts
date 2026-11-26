import { describe, expect, it, vi, beforeEach } from 'vitest';
import { TokenAndCostService } from './token-and-cost.service';

describe('TokenAndCostService', () => {
  const prismaMock = {
    aiModelPricing: {
      findFirst: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    $transaction: vi.fn(),
  } as any;

  let service: TokenAndCostService;

  beforeEach(() => {
    prismaMock.aiModelPricing.findFirst.mockReset();
    prismaMock.aiModelPricing.create.mockReset();
    prismaMock.aiModelPricing.updateMany.mockReset();
    prismaMock.$transaction.mockReset();
    service = new TokenAndCostService(prismaMock);
  });

  it('uses the supplied persisted pricing version rather than silently rewriting its rates', async () => {
    prismaMock.aiModelPricing.findFirst.mockResolvedValue({
      id: 'pricing-1',
      currency: 'EUR',
      inputCostMicrosPer1M: 71_250n,
      outputCostMicrosPer1M: 285_000n,
    });

    const result = await service.estimateCostMicrosEur({
      provider: 'google',
      model: 'gemini-2.5-flash',
      promptTokens: 1_000,
      completionTokens: 500,
    });

    expect(result).toEqual({
      estimatedCostMicrosEur: 214n,
      pricingId: 'pricing-1',
      currency: 'EUR',
    });
  });

  it('returns null cost when pricing is missing', async () => {
    prismaMock.aiModelPricing.findFirst.mockResolvedValue(null);

    const result = await service.estimateCostMicrosEur({
      provider: 'unknown',
      model: 'model-x',
      promptTokens: 100,
      completionTokens: 100,
    });

    expect(result).toEqual({
      estimatedCostMicrosEur: null,
      pricingId: null,
      currency: null,
    });
  });

  it('seeds default pricing when no active catalog exists', async () => {
    prismaMock.aiModelPricing.findFirst.mockResolvedValue(null);
    prismaMock.aiModelPricing.create.mockResolvedValue({});

    await service.ensureDefaultPricingCatalog();

    expect(prismaMock.aiModelPricing.create).toHaveBeenCalledTimes(2);
    expect(prismaMock.aiModelPricing.create.mock.calls[0][0].data).toMatchObject({
      provider: 'google', model: 'gemini-2.5-flash', currency: 'EUR',
      inputCostMicrosPer1M: 285_000n, outputCostMicrosPer1M: 2_375_000n,
    });
    expect(prismaMock.aiModelPricing.create.mock.calls[1][0].data).toMatchObject({
      model: 'text-embedding-004', inputCostMicrosPer1M: 71_250n, outputCostMicrosPer1M: 0n,
    });
  });

  it.each([
    { prompt: 1_000_000, output: 1_000_000, micros: 2_660_000n },
    { prompt: 1_000_000, output: 0, micros: 285_000n },
    { prompt: 0, output: 1_000_000, micros: 2_375_000n },
    { prompt: 5000, output: 500, micros: 2613n },
  ])('uses corrected Gemini rates and integer micro rounding for $prompt/$output', async ({ prompt, output, micros }) => {
    prismaMock.aiModelPricing.findFirst.mockResolvedValue({ id: 'price-2026-11-14', currency: 'EUR',
      inputCostMicrosPer1M: 285_000n, outputCostMicrosPer1M: 2_375_000n });
    const observedAt = new Date('2026-11-14T12:00:00Z');
    expect(await service.estimateCostMicrosEur({ provider: 'google', model: 'gemini-2.5-flash',
      promptTokens: prompt, completionTokens: output, observedAt })).toEqual({
        estimatedCostMicrosEur: micros, pricingId: 'price-2026-11-14', currency: 'EUR',
      });
    expect(prismaMock.aiModelPricing.findFirst.mock.calls[0][0].where.validFrom).toEqual({ lte: observedAt });
    expect(prismaMock.aiModelPricing.create).not.toHaveBeenCalled();
  });

  it('does not automatically replace an existing active catalog with the new source defaults', async () => {
    prismaMock.aiModelPricing.findFirst.mockResolvedValue({ id: 'older-persisted-price', inputCostMicrosPer1M: 71_250n });
    await service.ensureDefaultPricingCatalog();
    expect(prismaMock.aiModelPricing.create).not.toHaveBeenCalled();
    expect(prismaMock.aiModelPricing.updateMany).not.toHaveBeenCalled();
  });
});
