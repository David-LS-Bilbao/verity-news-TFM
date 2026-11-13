/**
 * AnalyzeController Unit Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Request, Response } from 'express';
import { AnalyzeController } from '../../../../src/infrastructure/http/controllers/analyze.controller';

// ============================================================================
// MOCKS (hoisted)
// ============================================================================

const { mockIncrementArticlesAnalyzed, mockReserveUsage, mockCompleteUsage, mockReleaseUsage } = vi.hoisted(() => ({
  mockIncrementArticlesAnalyzed: vi.fn(),
  mockReserveUsage: vi.fn(), mockCompleteUsage: vi.fn(), mockReleaseUsage: vi.fn(),
}));

vi.mock('../../../../src/infrastructure/monitoring/user-stats-tracker', () => ({
  UserStatsTracker: {
    incrementArticlesAnalyzed: mockIncrementArticlesAnalyzed,
    reserveUsage: mockReserveUsage, completeUsage: mockCompleteUsage, releaseUsage: mockReleaseUsage,
  },
}));

// ============================================================================
// HELPERS
// ============================================================================

function createRes() {
  const jsonMock = vi.fn();
  const statusMock = vi.fn(() => ({ json: jsonMock }));
  const setHeaderMock = vi.fn();
  const res = {
    status: statusMock as any,
    json: jsonMock as any,
    setHeader: setHeaderMock as any,
  } as Partial<Response>;
  return { res, jsonMock, statusMock, setHeaderMock };
}

const validArticleId = '3fa85f64-5717-4562-b3fc-2c963f66afa6';

// ============================================================================
// TEST SUITE
// ============================================================================

describe('AnalyzeController', () => {
  let controller: AnalyzeController;
  let analyzeUseCase: {
    execute: ReturnType<typeof vi.fn>;
    executeBatch: ReturnType<typeof vi.fn>;
    getStats: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockIncrementArticlesAnalyzed.mockResolvedValue(undefined);
    mockReserveUsage.mockResolvedValue({userId:'user-1',resource:'analysis',period:'2026-11',key:'reserved-key',fingerprint:'payload-hash',subscriptionPlan:'PREMIUM',usageBefore:{articlesAnalyzed:0,chatMessages:0,searchesPerformed:0}});
    mockCompleteUsage.mockResolvedValue(undefined);mockReleaseUsage.mockResolvedValue(undefined);
    analyzeUseCase = {
      execute: vi.fn(),
      executeBatch: vi.fn(),
      getStats: vi.fn(),
    };
    controller = new AnalyzeController(analyzeUseCase as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('analyzeArticle responde 200 y oculta internal_reasoning', async () => {
    const { res, statusMock, jsonMock } = createRes();
    const req = {
      body: { articleId: validArticleId },
      user: { uid: 'user-1', subscriptionPlan: 'FREE' },
    } as Request;

    analyzeUseCase.execute.mockResolvedValueOnce({
      articleId: validArticleId,
      summary: 'Resumen',
      biasScore: 0.1,
      analysis: {
        internal_reasoning: 'secret',
        summary: 'Resumen',
        biasScore: 0.1,
        biasRaw: 0,
        biasIndicators: [],
        clickbaitScore: 10,
        reliabilityScore: 90,
        sentiment: 'neutral',
        mainTopics: [],
        factCheck: { claims: [], verdict: 'SupportedByArticle', reasoning: '' },
      },
    });

    await controller.analyzeArticle(req, res as Response);

    expect(statusMock).toHaveBeenCalledWith(200);
    const payload = jsonMock.mock.calls[0][0];
    expect(payload.data.analysis.internal_reasoning).toBeUndefined();
    expect(mockReserveUsage).toHaveBeenCalled();expect(mockCompleteUsage).toHaveBeenCalled();expect(mockIncrementArticlesAnalyzed).not.toHaveBeenCalled();
  });

  it('analyzeArticle responde 403 en modo deep sin entitlement', async () => {
    const { res, statusMock, jsonMock } = createRes();
    const req = {
      body: { articleId: validArticleId, mode: 'deep' },
      user: {
        uid: 'user-1',
        email: 'free@example.com',
        subscriptionPlan: 'FREE',
        entitlements: { deepAnalysis: false },
      },
    } as Request;

    await controller.analyzeArticle(req, res as Response);

    expect(statusMock).toHaveBeenCalledWith(403);
    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        code: 'PREMIUM_REQUIRED',
        message: 'Solo para usuarios Premium',
      })
    );
    expect(analyzeUseCase.execute).not.toHaveBeenCalled();
  });

  it('analyzeArticle responde 200 en modo deep para usuario PREMIUM sin promo', async () => {
    const { res, statusMock } = createRes();
    const req = {
      body: { articleId: validArticleId, mode: 'deep' },
      user: {
        uid: 'user-1',
        email: 'premium@example.com',
        subscriptionPlan: 'PREMIUM',
        entitlements: { deepAnalysis: false },
      },
    } as Request;

    analyzeUseCase.execute.mockResolvedValueOnce({
      articleId: validArticleId,
      summary: 'Resumen premium',
      biasScore: 0.1,
      analysis: {
        summary: 'Resumen premium',
        biasScore: 0.1,
        biasRaw: 0,
        biasScoreNormalized: 0.1,
        biasIndicators: [],
        clickbaitScore: 10,
        reliabilityScore: 90,
        sentiment: 'neutral',
        mainTopics: [],
        factCheck: { claims: [], verdict: 'SupportedByArticle', reasoning: '' },
      },
      scrapedContentLength: 1200,
    });

    await controller.analyzeArticle(req, res as Response);

    expect(statusMock).toHaveBeenCalledWith(200);
    expect(analyzeUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'deep',
      })
    );
  });

  it('analyzeArticle responde 200 en modo deep con entitlement y devuelve secciones deep', async () => {
    const { res, statusMock, jsonMock } = createRes();
    const req = {
      body: { articleId: validArticleId, mode: 'deep' },
      user: {
        uid: 'user-1',
        email: 'premium@example.com',
        subscriptionPlan: 'FREE',
        entitlements: { deepAnalysis: true },
      },
    } as Request;

    analyzeUseCase.execute.mockResolvedValueOnce({
      articleId: validArticleId,
      summary: 'Resumen profundo',
      biasScore: 0.1,
      analysis: {
        summary: 'Resumen profundo',
        biasScore: 0.1,
        biasRaw: 0,
        biasScoreNormalized: 0.1,
        biasIndicators: [],
        clickbaitScore: 10,
        reliabilityScore: 90,
        traceabilityScore: 70,
        factualityStatus: 'no_determinable',
        evidence_needed: [],
        should_escalate: false,
        sentiment: 'neutral',
        mainTopics: [],
        factCheck: { claims: ['claim 1'], verdict: 'SupportedByArticle', reasoning: '' },
        deep: {
          sections: {
            known: ['K1'],
            unknown: ['U1'],
            quotes: ['"Q1"'],
            risks: ['R1'],
          },
        },
      },
      scrapedContentLength: 1500,
    });


    await controller.analyzeArticle(req, res as Response);

    expect(statusMock).toHaveBeenCalledWith(200);
    const payload = jsonMock.mock.calls[0][0];
    expect(payload.data.analysis.deep.sections.known).toEqual(expect.any(Array));
    expect(payload.data.analysis.deep.sections.unknown).toEqual(expect.any(Array));
    expect(payload.data.analysis.deep.sections.quotes).toEqual(expect.any(Array));
    expect(payload.data.analysis.deep.sections.risks).toEqual(expect.any(Array));
    expect(analyzeUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'deep',
      })
    );
  });

  it('analyzeBatch responde 200 y trackea exitosos', async () => {
    const { res, statusMock, jsonMock } = createRes();
    const req = { body: { limit: 2 }, user: { uid: 'user-1' } } as Request;

    analyzeUseCase.executeBatch.mockResolvedValueOnce({
      processed: 2,
      successful: 1,
      failed: 1,
      errors: [],
    });

    await controller.analyzeBatch(req, res as Response);

    expect(statusMock).toHaveBeenCalledWith(200);
    expect(mockIncrementArticlesAnalyzed).toHaveBeenCalledWith('user-1', 1);
    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        data: expect.objectContaining({ processed: 2 }),
      })
    );
  });

  it('getStats responde 200 con estadisticas', async () => {
    const { res, statusMock, jsonMock } = createRes();

    analyzeUseCase.getStats.mockResolvedValueOnce({
      totalArticles: 10,
      analyzedArticles: 5,
      percentAnalyzed: 50,
    });

    await controller.getStats({} as Request, res as Response);

    expect(statusMock).toHaveBeenCalledWith(200);
    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        data: expect.objectContaining({ percentAnalyzed: 50 }),
      })
    );
  });
  it('uses fresh canonical articles count returned by reservation rather than currentMonthUsage',async()=>{
    mockReserveUsage.mockResolvedValueOnce({userId:'user-1',resource:'analysis',period:'2026-11',key:'reserved-key',fingerprint:'payload-hash',subscriptionPlan:'FREE',usageBefore:{articlesAnalyzed:499,chatMessages:2,searchesPerformed:3}});
    analyzeUseCase.execute.mockResolvedValueOnce({articleId:validArticleId,analysis:{summary:'ok'}});
    const {res}=createRes();await controller.analyzeArticle({body:{articleId:validArticleId},user:{uid:'user-1',subscriptionPlan:'FREE',usageStats:{articlesAnalyzed:499,currentMonthUsage:0}}} as Request,res as Response);
    expect(analyzeUseCase.execute.mock.calls[0][0].user.usageStats).toEqual({articlesAnalyzed:499,chatMessages:2,searchesPerformed:3});
    expect(mockReserveUsage.mock.invocationCallOrder[0]).toBeLessThan(analyzeUseCase.execute.mock.invocationCallOrder[0]);
  });
  it('does not call the use case when persistent reservation refuses quota',async()=>{
    const {QuotaExceededError}=await import('../../../../src/domain/errors/domain.error');mockReserveUsage.mockRejectedValueOnce(new QuotaExceededError());
    const {res}=createRes();await expect(controller.analyzeArticle({body:{articleId:validArticleId},user:{uid:'user-1',subscriptionPlan:'FREE'}} as Request,res as Response)).rejects.toMatchObject({httpStatusCode:429});
    expect(analyzeUseCase.execute).not.toHaveBeenCalled();
  });

  it('releases only failures known to precede provider execution',async()=>{
    const {PaywallBlockedError}=await import('../../../../src/domain/errors/domain.error');
    analyzeUseCase.execute.mockRejectedValueOnce(new PaywallBlockedError());
    const {res}=createRes();await expect(controller.analyzeArticle({body:{articleId:validArticleId},user:{uid:'user-1',subscriptionPlan:'FREE'}}as Request,res as Response)).rejects.toMatchObject({httpStatusCode:422});
    expect(mockReleaseUsage).toHaveBeenCalledOnce();expect(mockCompleteUsage).not.toHaveBeenCalled();
  });
  it('releases the safe AI-disabled refusal without consuming quota', async () => {
    const { AiDisabledError } = await import('../../../../src/domain/errors/infrastructure.error');
    analyzeUseCase.execute.mockRejectedValueOnce(new AiDisabledError());
    const { res } = createRes();
    await expect(controller.analyzeArticle({ body: { articleId: validArticleId }, user: { uid: 'user-1', subscriptionPlan: 'FREE' } } as Request, res as Response)).rejects.toBeInstanceOf(AiDisabledError);
    expect(mockReleaseUsage).toHaveBeenCalledOnce();
    expect(mockCompleteUsage).not.toHaveBeenCalled();
  });
  it('retains reservation after an unknown failure and never retries provider work',async()=>{
    analyzeUseCase.execute.mockRejectedValueOnce(Error('unknown provider outcome'));
    const {res}=createRes();await expect(controller.analyzeArticle({body:{articleId:validArticleId},user:{uid:'user-1',subscriptionPlan:'FREE'}}as Request,res as Response)).rejects.toThrow('unknown provider outcome');
    expect(analyzeUseCase.execute).toHaveBeenCalledOnce();expect(mockReleaseUsage).not.toHaveBeenCalled();
  });

});




