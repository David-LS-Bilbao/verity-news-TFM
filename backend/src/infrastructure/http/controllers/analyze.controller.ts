/**
 * Analyze Controller (Infrastructure/Presentation Layer)
 * Handles HTTP requests for article analysis
 *
 * DEUDA TÉCNICA #7 (Sprint 14): Error handling centralizado
 * - ✅ Eliminados try-catch redundantes (capturados por asyncHandler)
 * - ✅ Removido handleError privado (duplicado del middleware global errorHandler)
 * - ✅ Los errores se propagan automáticamente al middleware errorHandler
 * - ✅ Implementación más limpia y mantenible
 */

import { Request, Response } from 'express';
import { AnalyzeArticleUseCase } from '../../../application/use-cases/analyze-article.usecase';
import { analyzeArticleSchema, analyzeBatchSchema } from '../schemas/analyze.schema';
import { UserStatsTracker } from '../../monitoring/user-stats-tracker';
import { EntityNotFoundError, PaywallBlockedError, QuotaExceededError, FeatureLockedError, UnauthorizedError } from '../../../domain/errors/domain.error';
import { AiDisabledError } from '../../../domain/errors/infrastructure.error';
import { sanitizeArticleAnalysis } from '../dto/article-analysis.dto';

export class AnalyzeController {
  constructor(private readonly analyzeArticleUseCase: AnalyzeArticleUseCase) {}

  /**
   * POST /api/analyze/article
   * Analyze a single article by ID
   *
   * Los errores se propagan automáticamente al middleware errorHandler:
   * - ZodError (invalid input) → 400 Bad Request
   * - EntityNotFoundError (article not found) → 404 Not Found
   * - ValidationError → 400 Bad Request
   * - ExternalAPIError (Gemini, etc.) → 503 Service Unavailable
   * - QuotaExceededError → 429 Too Many Requests (Sprint 14)
   * - Otros DomainErrors → según su httpStatusCode
   * - Unknown errors → 500 Internal Server Error
   */
  async analyzeArticle(req: Request, res: Response): Promise<void> {
    console.log(`\n[AnalyzeController] 🟣 POST /api/analyze/article received`);



    // Validate request body with Zod (Shift Left Security)
    // Si hay error, Zod lanza ZodError que captura asyncHandler → errorHandler
    const validatedInput = analyzeArticleSchema.parse(req.body);
    console.log(`[AnalyzeController]    ✅ Validation passed`);

    const hasPremiumPlan = req.user?.subscriptionPlan === 'PREMIUM';
    const hasDeepEntitlement = req.user?.entitlements?.deepAnalysis === true;
    const canUseDeepAnalysis = hasPremiumPlan || hasDeepEntitlement;
    if (validatedInput.mode === 'deep' && !canUseDeepAnalysis) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.status(403).json({
        success: false,
        code: 'PREMIUM_REQUIRED',
        message: 'Solo para usuarios Premium',
        error: {
          code: 'PREMIUM_REQUIRED',
          message: 'Solo para usuarios Premium',
        },
      });
      return;
    }

    if (!req.user) throw new UnauthorizedError();
    const requestId = this.resolveRequestId(req);
    const reservation = await UserStatsTracker.reserveUsage(req.user.uid, 'analysis',
      this.getHeaderValue(req, 'idempotency-key') ?? requestId, JSON.stringify(validatedInput));
    const correlationId = this.resolveCorrelationId(req, requestId);

    // Sprint 14: Pass user to use case for quota enforcement
    const input = {
      ...validatedInput,
      observabilityContext: {
        requestId,
        correlationId,
        endpoint: `${req.method} ${req.originalUrl}`,
        userId: req.user?.uid,
        entityType: 'article',
        entityId: validatedInput.articleId,
        metadata: {
          requestedAnalysisMode: validatedInput.analysisMode ?? null,
          requestedDepthMode: validatedInput.mode ?? 'standard',
        },
      },
      user: req.user
        ? {
            id: req.user.uid,
            subscriptionPlan: reservation.subscriptionPlan,
            usageStats: reservation.usageBefore,
          }
        : undefined,
    };

    console.log(`[AnalyzeController]    📞 Calling use case for article: ${input.articleId.substring(0, 8)}...`);

    // Execute use case
    // Cualquier error (EntityNotFoundError, ExternalAPIError, QuotaExceededError, etc.) se propaga
    let result;
    try {
      result = await this.analyzeArticleUseCase.execute(input);
      await UserStatsTracker.completeUsage(reservation);
    } catch (error) {
      // These errors are guaranteed before provider execution in this use case.
      if (error instanceof EntityNotFoundError || error instanceof PaywallBlockedError ||
          error instanceof QuotaExceededError || error instanceof FeatureLockedError || error instanceof AiDisabledError) {
        await UserStatsTracker.releaseUsage(reservation);
      }
      // Unknown/provider/DB outcomes remain reserved across retries and restarts.
      throw error;
    }
    console.log(`[AnalyzeController]    ✅ Use case returned result:`, {
      articleId: result.articleId.substring(0, 8),
      summary: result.summary?.substring(0, 40),
      biasScore: result.biasScore,
    });

    const publicAnalysis = sanitizeArticleAnalysis(result.analysis);

    console.log(`[AnalyzeController]    📤 Sending response (200 OK)`);

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.status(200).json({
      success: true,
      data: {
        ...result,
        analysis: publicAnalysis,
      },
      message: 'Article analyzed successfully',
    });
  }

  /**
   * POST /api/analyze/batch
   * Analyze multiple unanalyzed articles
   */
  async analyzeBatch(req: Request, res: Response): Promise<void> {
    // Validate request body with Zod
    const validatedInput = analyzeBatchSchema.parse(req.body);

    // Execute use case
    const result = await this.analyzeArticleUseCase.executeBatch(validatedInput);

    // Track user stats (if authenticated, non-blocking)
    if (req.user?.uid && result.successful > 0) {
      await UserStatsTracker.incrementArticlesAnalyzed(req.user.uid, result.successful);
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.status(200).json({
      success: true,
      data: result,
      message: `Processed ${result.processed} articles: ${result.successful} successful, ${result.failed} failed`,
    });
  }

  /**
   * GET /api/analyze/stats
   * Get analysis statistics
   */
  async getStats(_req: Request, res: Response): Promise<void> {
    const stats = await this.analyzeArticleUseCase.getStats();

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.status(200).json({
      success: true,
      data: stats,
      message: `${stats.percentAnalyzed}% of articles analyzed`,
    });
  }

  private resolveRequestId(req: Request): string {
    if (typeof req.id === 'string' && req.id.trim().length > 0) {
      return req.id.trim();
    }

    const headerRequestId = this.getHeaderValue(req, 'x-request-id');
    if (headerRequestId && headerRequestId.trim().length > 0) {
      return headerRequestId.trim();
    }

    return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }

  private resolveCorrelationId(req: Request, fallbackRequestId: string): string {
    const headerCorrelationId = this.getHeaderValue(req, 'x-correlation-id');
    if (headerCorrelationId && headerCorrelationId.trim().length > 0) {
      return headerCorrelationId.trim();
    }

    return fallbackRequestId;
  }

  private getHeaderValue(req: Request, headerName: string): string | undefined {
    if (typeof req.header === 'function') {
      return req.header(headerName) ?? undefined;
    }

    const candidate = req.headers?.[headerName] ?? req.headers?.[headerName.toLowerCase()];
    return Array.isArray(candidate) ? candidate[0] : candidate;
  }
}
