/**
 * Search Controller (Infrastructure/Presentation Layer)
 * Handles HTTP requests for semantic search
 */

import { Request, Response } from 'express';
import { SearchNewsUseCase } from '../../../application/use-cases/search-news.usecase';
import { ValidationError } from '../../../domain/errors/domain.error';
import { ExternalAPIError, DatabaseError } from '../../../domain/errors/infrastructure.error';
import { UserStatsTracker } from '../../monitoring/user-stats-tracker';
import { z } from 'zod';
import { INewsArticleRepository } from '../../../domain/repositories/news-article.repository';
import { parsePublicArticleAnalysis } from '../dto/article-analysis.dto';

const searchQuerySchema = z.object({
  q: z.string().trim().min(2, 'Query must be at least 2 characters'),
  limit: z.coerce.number().int().min(1).max(50).optional(),
}).passthrough();

export class SearchController {
  constructor(
    private readonly searchNewsUseCase: SearchNewsUseCase,
    private readonly rights?: Pick<INewsArticleRepository, 'getUserUnlockedArticleIds' | 'getUserFavoriteArticleIds'>,
  ) {}

  /**
   * GET /api/search?q=query&limit=10
   * Semantic search for news articles
   */
  async search(req: Request, res: Response): Promise<void> {
    try {
      const parsed = searchQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        throw new ValidationError(parsed.error.issues.map(issue => issue.message).join('; '));
      }

      const { q, limit } = parsed.data;
      const effectiveLimit = limit ?? 10;
      const requestId = this.resolveRequestId(req);
      const correlationId = this.resolveCorrelationId(req, requestId);

      const result = await this.searchNewsUseCase.execute({
        query: q,
        limit: effectiveLimit,
        observabilityContext: {
          requestId,
          correlationId,
          endpoint: `${req.method} ${req.originalUrl}`,
          userId: req.user?.uid,
          entityType: 'search_query',
          metadata: {
            limit: effectiveLimit,
            queryLength: q.length,
          },
        },
      });

      // Track user stats (if authenticated)
      if (req.user?.uid) {
        UserStatsTracker.incrementSearches(req.user.uid, 1).catch(err => 
          console.error('[SearchController] Failed to track search:', err)
        );
      }

      const ids = result.results.map(article => article.id);
      let unlocked = new Set<string>(), favorites = new Set<string>();
      if (req.user?.uid && this.rights && ids.length > 0) {
        [unlocked, favorites] = await Promise.all([
          this.rights.getUserUnlockedArticleIds(req.user.uid, ids),
          this.rights.getUserFavoriteArticleIds(req.user.uid, ids),
        ]);
      }
      if (typeof res.setHeader === 'function') res.setHeader('Cache-Control', 'no-store');
      // Same per-user unlock policy as news detail: subscription/role alone never unlock an article.
      // Map domain entities to API response format
      const searchResults = result.results.map((article) => {
        const json = article.toJSON();
        return {
          id: json.id,
          title: json.title,
          description: json.description,
          content: json.accessStatus === 'PAYWALLED' || json.accessStatus === 'RESTRICTED' ? null : json.content,
          url: json.url,
          urlToImage: json.urlToImage,
          source: json.source,
          author: json.author,
          publishedAt: json.publishedAt,
          category: json.category,
          language: json.language,
          summary: unlocked.has(json.id) ? json.summary : null,
          biasScore: unlocked.has(json.id) ? json.biasScore : null,
          analysis: unlocked.has(json.id) ? parsePublicArticleAnalysis(json.analysis, req.user) : null,
          hasAnalysis: json.analyzedAt !== null,
          isFavorite: favorites.has(json.id),
          analyzedAt: json.analyzedAt,
        };
      });

      res.status(200).json({
        success: true,
        data: {
          query: result.query,
          results: searchResults,
          totalFound: result.totalFound,
        },
      });
    } catch (error) {
      this.handleError(error, res);
    }
  }

  /**
   * Centralized error handling
   */
  private handleError(error: unknown, res: Response): void {
    console.error('SearchController Error:', error);

    if (error instanceof ValidationError) {
      res.status(400).json({
        success: false,
        error: 'Validation Error',
        message: error.message,
      });
      return;
    }

    if (error instanceof ExternalAPIError) {
      res.status(503).json({
        success: false,
        error: 'Service Unavailable',
        message: `Search service temporarily unavailable: ${error.message}`,
      });
      return;
    }

    if (error instanceof DatabaseError) {
      res.status(500).json({
        success: false,
        error: 'Database Error',
        message: 'Failed to retrieve search results',
      });
      return;
    }

    res.status(500).json({
      success: false,
      error: 'Internal Server Error',
      message: 'An unexpected error occurred during search',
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
