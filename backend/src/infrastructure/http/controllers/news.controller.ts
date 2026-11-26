/**
 * NewsController (Infrastructure/Presentation Layer)
 * Handles HTTP requests for news articles.
 *
 * PRIVACY: Favorites are per-user (junction table), not global.
 * All favorite operations require authentication.
 */

import { Request, Response } from 'express';
import { INewsArticleRepository, ParsedLocation } from '../../../domain/repositories/news-article.repository';
import { ToggleFavoriteUseCase } from '../../../application/use-cases/toggle-favorite.usecase';
import { NewsArticle } from '../../../domain/entities/news-article.entity';
import { getPrismaClient } from '../../persistence/prisma.client';
import { ValidationError } from '../../../domain/errors/domain.error';
import { z } from 'zod';
import { getAnalysisFreshness } from '../../../domain/services/article-analysis-freshness';
import { canViewDeepAnalysis, sanitizeArticleAnalysis } from '../dto/article-analysis.dto';

const newsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional(),
  offset: z.coerce.number().int().min(0).optional(),
  category: z.string().trim().min(1).optional(),
  location: z.string().trim().min(1).optional(),
  refresh: z.enum(['true', 'false']).optional(),
  favorite: z.enum(['true', 'false']).optional(),
}).passthrough();

const newsSearchQuerySchema = z.object({
  q: z.string().trim().min(1, 'Query parameter "q" is required'),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  offset: z.coerce.number().int().min(0).optional(),
}).passthrough();

function parseLocationInput(input: string): ParsedLocation {
  const trimmed = input.trim();
  if (!trimmed) return { city: 'Madrid' };

  const parts = trimmed.split(',').map(p => p.trim()).filter(Boolean);

  return {
    city: parts[0] || 'Madrid',
    province: parts[1],
    region: undefined, // TODO: provincia→región mapping
  };
}

function buildLocalIngestQuery(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';

  // Expand "City, Region" into "City Region" to broaden RSS matching.
  return trimmed
    .split(',')
    .map((token) => token.trim())
    .filter(Boolean)
    .join(' ');
}

function setOptionalHeader(res: Response, name: string, value: string): void {
  if (typeof res.setHeader === 'function') {
    res.setHeader(name, value);
  }
}

function sanitizePotentialMojibake(text: string): string {
  const compact = text.replace(/\s+/g, ' ').trim();
  if (!compact || !/[ÃÂâ]/.test(compact)) {
    return compact;
  }

  try {
    let repaired = compact;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (!/[ÃÂâ]/.test(repaired)) {
        break;
      }
      repaired = Buffer.from(repaired, 'latin1').toString('utf8').trim();
    }
    if (repaired && !repaired.includes('Ã')) {
      return repaired;
    }
  } catch {
    return compact;
  }

  return compact.replace(/Ã/g, '');
}

function sanitizeResponsePayload<T>(value: T): T {
  const sanitize = (entry: unknown): unknown => {
    if (entry instanceof Date) {
      const timestamp = entry.getTime();
      return Number.isNaN(timestamp) ? null : entry.toISOString();
    }

    if (typeof entry === 'string') {
      return sanitizePotentialMojibake(entry);
    }
    if (Array.isArray(entry)) {
      return entry.map((nestedEntry) => sanitize(nestedEntry));
    }
    if (entry && typeof entry === 'object') {
      const prototype = Object.getPrototypeOf(entry);
      if (prototype !== Object.prototype && prototype !== null) {
        return entry;
      }

      const sanitizedRecord: Record<string, unknown> = {};
      for (const [key, nestedValue] of Object.entries(entry as Record<string, unknown>)) {
        sanitizedRecord[key] = sanitize(nestedValue);
      }
      return sanitizedRecord;
    }
    return entry;
  };

  return sanitize(value) as T;
}

/**
 * Transform domain article to HTTP response format
 * Parses the analysis JSON string into an object for frontend consumption
 *
 * PRIVACY ENHANCEMENT (Sprint 18.1):
 * - If user hasn't favorited the article, masks AI analysis fields (analysis, summary, biasScore)
 * - Adds `hasAnalysis` boolean to indicate analysis is available for instant retrieval
 * - This ensures analysis data is "private" or "on-demand" per user
 *
 * @param article - Domain entity
 * @param maskAnalysis - If true, hides AI analysis fields for privacy (user hasn't favorited)
 */
function toHttpResponse(article: NewsArticle, maskAnalysis = false, publicPreviewOnly = false, viewer?: unknown) {
  const json = article.toJSON();
  const blocked = json.analysisBlocked || json.accessStatus === 'PAYWALLED' || json.accessStatus === 'RESTRICTED';
  if (publicPreviewOnly || blocked) json.content = null;
  const hasAnalysis = !blocked && json.analyzedAt !== null;

  // Only unlocked, accessible results expose the analysis or its freshness.
  if (maskAnalysis || publicPreviewOnly || blocked) {
    return sanitizeResponsePayload({
      ...json,
      // Mask AI fields (null indicates not available to this user)
      analysis: null,
      summary: null,
      biasScore: null,
      ...(blocked ? { analyzedAt: null } : {}),
      // Signal that analysis exists and is ready for instant retrieval
      hasAnalysis,
    });
  }

  const stored = article.getStoredAnalysis(canViewDeepAnalysis(viewer));
  if (!stored) return sanitizeResponsePayload({ ...json, analysis: null, hasAnalysis });

  return sanitizeResponsePayload({
    ...json,
    summary: stored.analysis.summary,
    biasScore: stored.analysis.biasScoreNormalized ?? stored.analysis.biasScore ?? json.biasScore,
    analyzedAt: stored.analyzedAt,
    analysis: sanitizeArticleAnalysis(stored.analysis, viewer),
    analysisFreshness: getAnalysisFreshness(stored.analysis.promptVersion),
    hasAnalysis,
  });
}

export class NewsController {
  constructor(
    private readonly repository: INewsArticleRepository,
    private readonly toggleFavoriteUseCase: ToggleFavoriteUseCase
  ) {}

  /**
   * GET /api/news
   * Get all news with pagination and optional filters.
   * Uses optionalAuthenticate: if user is authenticated, enriches with per-user favorites.
   *
   * Sprint 20: Smart topic handling for geolocation and unified categories
   */
  async getNews(req: Request, res: Response): Promise<void> {
    try {
      const parsed = newsQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        throw new ValidationError(parsed.error.issues.map(issue => issue.message).join('; '));
      }

      const { limit, offset, category, favorite, location, refresh } = parsed.data;
      const resolvedLimit = limit ?? 20;
      const resolvedOffset = offset ?? 0;
      let resolvedCategory = category;
      const onlyFavorites = favorite === 'true';
      // refresh only re-reads persisted news; ingestion requires an administrative POST.
      const refreshRequested = refresh === 'true';

      // Per-user favorites require authentication
      const userId = req.user?.uid;

      if (onlyFavorites && !userId) {
        res.status(401).json({
          success: false,
          error: 'Debes iniciar sesion para ver tus favoritos',
        });
        return;
      }

      // =========================================================================
      // SPRINT 20: SMART TOPIC HANDLING - GEOLOCATION & UNIFIED CATEGORIES
      // =========================================================================

      // SPECIAL CASE 1: 'local' topic requires user location
      if (resolvedCategory === 'local') {
        if (!userId) {
          res.status(401).json({
            success: false,
            error: 'Debes iniciar sesión para ver noticias locales',
          });
          return;
        }

        // Get user's location from database
        const prisma = getPrismaClient();
        const user = await prisma.user.findUnique({
          where: { id: userId },
          select: { location: true },
        });

        const requestedInput = location || user?.location || 'Madrid';
        const parsed = parseLocationInput(requestedInput);
        const city = parsed.city; // Para compatibilidad con código existente
        const ingestQuery = requestedInput ? buildLocalIngestQuery(requestedInput) : city;
        const refreshMeta: {
          forced: boolean;
          requested: boolean;
          attempted: boolean;
          status: 'read_only';
          timeoutMs: number;
          durationMs: number;
          pending: boolean;
          queryUsed: string;
          ingest: null | {
            totalFetched: number;
            newArticles: number;
            duplicates: number;
            errors: number;
            source: string;
            timestamp: string;
          };
        } = {
          forced: false,
          requested: refreshRequested,
          attempted: false,
          status: 'read_only',
          timeoutMs: 0,
          durationMs: 0,
          pending: false,
          queryUsed: ingestQuery,
          ingest: null,
        };

        // Sprint 28 BUG #1 FIX + vNext: searchLocalArticles con fallback progresivo
        const { articles: localNews, scopeUsed } = await this.repository.searchLocalArticles(
          parsed,
          resolvedLimit,
          resolvedOffset,
          userId
        );
        const localTotal = localNews.length; // Total basado en scopeUsed real

        // If no results, suggest fallback
        if (localNews.length === 0) {
          setOptionalHeader(res, 'x-local-refresh-status', refreshMeta.status);
          setOptionalHeader(res, 'x-local-refresh-forced', String(refreshMeta.forced));
          setOptionalHeader(res, 'x-local-refresh-attempted', String(refreshMeta.attempted));
          if (refreshMeta.ingest) {
            setOptionalHeader(res, 'x-local-refresh-new-articles', String(refreshMeta.ingest.newArticles));
          }
          res.json({
            success: true,
            data: [],
            pagination: { total: localTotal, limit: resolvedLimit, offset: resolvedOffset, hasMore: false },
            meta: {
              message: `No hay noticias recientes sobre ${city}. Intenta con una búsqueda manual.`,
              refresh: refreshMeta,
            },
          });
          return;
        }

        // Mask analysis for articles user hasn't unlocked
        let unlockedIds = new Set<string>();
        const articleIds = localNews.map(a => a.id);
        unlockedIds = await this.repository.getUserUnlockedArticleIds(userId, articleIds);

        const data = localNews.map(article => {
          const shouldMask = !unlockedIds.has(article.id);
          return toHttpResponse(article, shouldMask, !userId, req.user);
        });

        setOptionalHeader(res, 'x-local-refresh-status', refreshMeta.status);
        setOptionalHeader(res, 'x-local-refresh-forced', String(refreshMeta.forced));
        setOptionalHeader(res, 'x-local-refresh-attempted', String(refreshMeta.attempted));
        if (refreshMeta.ingest) {
          setOptionalHeader(res, 'x-local-refresh-new-articles', String(refreshMeta.ingest.newArticles));
        }
        res.json({
          success: true,
          data,
          pagination: {
            total: localTotal,
            limit: resolvedLimit,
            offset: resolvedOffset,
            hasMore: resolvedOffset + localNews.length < localTotal,
          },
          meta: {
            location: city,
            message: scopeUsed === 'city'
              ? `Noticias locales para ${city}`
              : scopeUsed === 'province'
              ? `Noticias de ${parsed.province || 'la provincia'} (cobertura local limitada)`
              : 'Noticias locales de España',
            localMeta: {
              requested: requestedInput,
              resolved: {
                city: parsed.city,
                province: parsed.province,
                region: parsed.region,
              },
              scopeUsed,
              ttlMinutes: Number(process.env.LOCAL_INGEST_TTL_MINUTES) || 15,
              fetchedAt: new Date().toISOString(),
            },
            refresh: refreshMeta,
          },
        });
        return;
      }

      // SPECIAL CASE 2: 'ciencia-tecnologia' topic (unified category)
      // Search for both 'ciencia' AND 'tecnologia' articles with stable interleaving.
      // We build the merged sequence from offset 0 and then slice the requested window
      // so pagination stays consistent across pages without duplicates.
      if (resolvedCategory === 'ciencia-tecnologia') {
        const targetSize = resolvedOffset + resolvedLimit;
        const fetchPerCategory = Math.max(targetSize, Math.ceil(resolvedLimit / 2));

        let cienciaNews: NewsArticle[] = [];
        let tecnologiaNews: NewsArticle[] = [];

        cienciaNews = await this.repository.findAll({
          limit: fetchPerCategory,
          offset: 0,
          category: 'ciencia',
          onlyFavorites,
          userId,
        });

        tecnologiaNews = await this.repository.findAll({
          limit: fetchPerCategory,
          offset: 0,
          category: 'tecnologia',
          onlyFavorites,
          userId,
        });

        const mergedSequence: NewsArticle[] = [];
        const maxLength = Math.max(cienciaNews.length, tecnologiaNews.length);
        for (let i = 0; i < maxLength && mergedSequence.length < targetSize; i++) {
          if (i < cienciaNews.length) {
            mergedSequence.push(cienciaNews[i]);
          }
          if (i < tecnologiaNews.length && mergedSequence.length < targetSize) {
            mergedSequence.push(tecnologiaNews[i]);
          }
        }
        const news = mergedSequence.slice(resolvedOffset, targetSize);

        // Get total count (sum of both categories)
        const cienciaCount = await this.repository.countFiltered({ category: 'ciencia', onlyFavorites, userId });
        const tecnologiaCount = await this.repository.countFiltered({ category: 'tecnologia', onlyFavorites, userId });
        const total = cienciaCount + tecnologiaCount;

        // Mask analysis for articles user hasn't unlocked
        let unlockedIds = new Set<string>();
        if (userId) {
          const articleIds = news.map(a => a.id);
          unlockedIds = await this.repository.getUserUnlockedArticleIds(userId, articleIds);
        }

        const data = news.map(article => {
          const shouldMask = !unlockedIds.has(article.id);
          return toHttpResponse(article, shouldMask, !userId, req.user);
        });

        res.json({
          success: true,
          data,
          pagination: {
            total,
            limit: resolvedLimit,
            offset: resolvedOffset,
            hasMore: resolvedOffset + news.length < total,
          },
          meta: {
            message: 'Noticias de Ciencia y Tecnología',
          },
        });
        return;
      }

      // NORMAL CASE: Standard category or no category
      // Fetch articles with per-user favorite enrichment
      const news = await this.repository.findAll({
        limit: resolvedLimit,
        offset: resolvedOffset,
        category: resolvedCategory,
        onlyFavorites,
        userId,
      });

      // Get count for pagination
      const total = resolvedCategory || onlyFavorites
        ? await this.repository.countFiltered({ category: resolvedCategory, onlyFavorites, userId })
        : await this.repository.count();

      // Sprint 18.2: PRIVACY - Mask analysis for articles user hasn't UNLOCKED
      // (user can favorite ❤️ without unlocking analysis ✨)
      let unlockedIds = new Set<string>();
      if (userId) {
        const articleIds = news.map(a => a.id);
        unlockedIds = await this.repository.getUserUnlockedArticleIds(userId, articleIds);
      }

      const data = news.map(article => {
        const shouldMask = !unlockedIds.has(article.id); // If not unlocked, hide analysis
        return toHttpResponse(article, shouldMask, !userId, req.user);
      });

      res.json({
        success: true,
        data,
        pagination: {
          total,
          limit: resolvedLimit,
          offset: resolvedOffset,
          hasMore: resolvedOffset + news.length < total,
        },
      });
    } catch (error) {
      if (error instanceof ValidationError) {
        res.status(400).json({
          success: false,
          error: 'Validation Error',
          message: error.message,
        });
        return;
      }

      console.error('Error fetching news:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error',
      });
    }
  }

  /**
   * GET /api/news/:id
   * Get a single news article by ID.
   * If user is authenticated, enriches with per-user favorite status.
   */
  async getNewsById(req: Request, res: Response): Promise<void> {
    try {
      const id = req.params.id as string;

      if (!id) {
        res.status(400).json({
          success: false,
          error: 'Missing article ID',
        });
        return;
      }

      const article = await this.repository.findById(id);

      if (!article) {
        res.status(404).json({
          success: false,
          error: 'Article not found',
        });
        return;
      }

      // Enrich with per-user favorite status
      const userId = req.user?.uid;
      let enrichedArticle = article;

      if (userId) {
        const favoriteIds = await this.repository.getUserFavoriteArticleIds(userId, [id]);
        const isFav = favoriteIds.has(id);
        enrichedArticle = article.withFavorite(isFav);
      } else {
        enrichedArticle = article.withFavorite(false);
      }

      // Sprint 18.2: PRIVACY - Mask analysis if user hasn't UNLOCKED it
      // (user can favorite ❤️ without unlocking analysis ✨)
      let shouldMask = true;
      if (userId) {
        const unlockedIds = await this.repository.getUserUnlockedArticleIds(userId, [id]);
        shouldMask = !unlockedIds.has(id);
      }

      res.json({
        success: true,
        data: toHttpResponse(enrichedArticle, shouldMask, !userId, req.user),
      });
    } catch (error) {
      console.error('Error fetching article:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error',
      });
    }
  }

  /**
   * PATCH /api/news/:id/favorite
   * Toggle favorite status of an article FOR THE AUTHENTICATED USER.
   * Requires authentication (authenticate middleware).
   */
  async toggleFavorite(req: Request, res: Response): Promise<void> {
    try {
      const articleId = req.params.id as string;
      const userId = req.user?.uid;

      if (!userId) {
        res.status(401).json({
          success: false,
          error: 'Debes iniciar sesion para gestionar favoritos',
        });
        return;
      }

      if (!articleId) {
        res.status(400).json({
          success: false,
          error: 'Missing article ID',
        });
        return;
      }

      const result = await this.toggleFavoriteUseCase.execute({ articleId, userId });

      res.json({
        success: true,
        data: {
          id: articleId,
          isFavorite: result.isFavorite,
        },
        isFavorite: result.isFavorite,
      });
    } catch (error: unknown) {
      console.error('Error toggling favorite:', error);

      const errorMessage =
        error instanceof Error ? error.message : 'Internal server error';

      if (errorMessage.includes('not found')) {
        res.status(404).json({
          success: false,
          error: errorMessage,
        });
        return;
      }

      res.status(500).json({
        success: false,
        error: errorMessage,
      });
    }
  }

  // =========================================================================
  // SPRINT 19: WATERFALL SEARCH ENGINE
  // =========================================================================

  /**
   * GET /api/news/search
   * Search news articles using Waterfall strategy:
   * LEVEL 1: Quick DB search (Full-Text Search)
   * LEVEL 2: If no results, trigger reactive ingestion (deep search) + retry DB
   * LEVEL 3: If still no results, return fallback with Google News suggestion
   *
   * Uses optionalAuthenticate: enriches results with per-user favorites if authenticated
   */
  async search(req: Request, res: Response): Promise<void> {
    try {
      const parsed = newsSearchQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        throw new ValidationError(parsed.error.issues.map(issue => issue.message).join('; '));
      }

      const { q, limit } = parsed.data;
      const resolvedLimit = limit ?? 20;
      const userId = req.user?.uid;

      // =====================================================================
      // LEVEL 1: QUICK DB SEARCH (Full-Text Search)
      // =====================================================================
      const results = await this.repository.searchArticles(q, resolvedLimit, userId);

      // If NO results, log warning
      if (results.length === 0) {
        console.warn(`⚠️ LEVEL 1: Search returned 0 results for query: "${q}"`);
      }

      // If results found, return immediately
      if (results.length > 0) {
        // Sprint 18.2: Mask analysis for articles user hasn't unlocked
        let unlockedIds = new Set<string>();
        if (userId) {
          const articleIds = results.map(a => a.id);
          unlockedIds = await this.repository.getUserUnlockedArticleIds(userId, articleIds);
        }

        const data = results.map(article => {
          const shouldMask = !unlockedIds.has(article.id);
          return toHttpResponse(article, shouldMask, !userId, req.user);
        });

        res.json({
          success: true,
          data,
          meta: {
            total: results.length,
            query: q,
            level: 1,
            message: 'Results from database',
          },
        });
        return;
      }

      // =====================================================================
      // LEVEL 3: FALLBACK WITH EXTERNAL SUGGESTION
      // =====================================================================
      const encodedQuery = encodeURIComponent(q);

      res.json({
        success: true,
        data: [],
        meta: {
          total: 0,
          query: q,
          level: 3,
          message: 'No results found',
        },
        suggestion: {
          message: 'No hemos encontrado noticias recientes sobre este tema en nuestras fuentes.',
          actionText: 'Buscar en Google News',
          externalLink: `https://news.google.com/search?q=${encodedQuery}&hl=es&gl=ES&ceid=ES:es`,
        },
      });
    } catch (error) {
      if (error instanceof ValidationError) {
        res.status(400).json({
          success: false,
          error: 'Validation Error',
          message: error.message,
        });
        return;
      }

      console.error('[NewsController.search] Error:', error);

      res.status(500).json({
        success: false,
        error: 'Internal server error',
      });
    }
  }
}
