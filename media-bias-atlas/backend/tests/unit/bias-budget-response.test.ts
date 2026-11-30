import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({ article: vi.fn(), feed: vi.fn() }));
vi.mock('@prisma/client', () => ({ PrismaClient: class {} }));
vi.mock('../../src/infrastructure/database/prismaClient', () => ({ prisma: {} }));
vi.mock('../../src/infrastructure/database/PrismaArticleRepository', () => ({ PrismaArticleRepository: class {} }));
vi.mock('../../src/infrastructure/database/PrismaArticleBiasAnalysisRepository', () => ({ PrismaArticleBiasAnalysisRepository: class {} }));
vi.mock('../../src/infrastructure/ai/createArticleBiasAIProvider', () => ({ createArticleBiasAIProvider: () => ({}) }));
vi.mock('../../src/infrastructure/observability', () => ({ aiObservabilityService: undefined,
  promptRegistryService: undefined, tokenAndCostService: undefined }));
vi.mock('../../src/application/use-cases/bias-analysis/AnalyzeArticleBiasUseCase', () => ({
  AnalyzeArticleBiasUseCase: class { execute = calls.article; },
}));
vi.mock('../../src/application/use-cases/bias-analysis/AnalyzeFeedBiasUseCase', () => ({
  AnalyzeFeedBiasUseCase: class { execute = calls.feed; },
}));

import { BiasAnalysisController } from '../../src/infrastructure/http/controllers/BiasAnalysisController';

const response = () => ({ status: vi.fn().mockReturnThis(), json: vi.fn() });
const request = (params: Record<string, string>) => ({ params, method: 'POST', originalUrl: '/api/test',
  header: () => undefined });
beforeEach(() => vi.clearAllMocks());

describe('MBA budget response', () => {
  it('returns a clear 503 for a single analysis without provider diagnostics', async () => {
    calls.article.mockResolvedValue({ analysis: { status: 'FAILED', rawJson: 'PRIVATE' },
      reusedExisting: false, invokedAI: false, budgetUnavailable: true });
    const res = response(), next = vi.fn();
    await BiasAnalysisController.analyzeArticle(request({ articleId: 'article-1' }) as any, res as any, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ code: 'AI_BUDGET_UNAVAILABLE',
      message: expect.stringContaining('límite global de gasto') }));
    expect(JSON.stringify(res.json.mock.calls[0][0])).not.toContain('PRIVATE');
  });

  it('reports the stopped feed and work already completed', async () => {
    calls.feed.mockResolvedValue({ budgetUnavailable: true, analyzedNow: 1, alreadyCompleted: 0, failed: 1 });
    const res = response(), next = vi.fn();
    await BiasAnalysisController.analyzeFeed(request({ feedId: 'feed-1' }) as any, res as any, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      code: 'AI_BUDGET_UNAVAILABLE', analyzedNow: 1, failed: 1,
    }));
  });
});
