/**
 * Prisma NewsArticle Repository Implementation (Infrastructure Layer)
 */

import { PrismaClient, Prisma } from '@prisma/client';
import { Client } from 'pg';
import {
  INewsArticleRepository,
  FindAllParams,
  ParsedLocation,
} from '../../domain/repositories/news-article.repository';
import { NewsArticle } from '../../domain/entities/news-article.entity';
import { DatabaseError } from '../../domain/errors/infrastructure.error';
import { ArticleMapper } from './article-mapper';

export class PrismaNewsArticleRepository implements INewsArticleRepository {
  private readonly mapper = new ArticleMapper();

  constructor(private readonly prisma: PrismaClient) {}

  async save(article: NewsArticle): Promise<void> {
    try {
      await this.prisma.article.upsert(this.mapper.toUpsertData(article));
    } catch (error) {
      throw new DatabaseError(
        `Failed to save article: ${(error as Error).message}`,
        error as Error
      );
    }
  }

  async tryWithAnalysisLock<T>(
    articleId: string,
    work: () => Promise<T>
  ): Promise<{ acquired: true; value: T } | { acquired: false }> {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new DatabaseError('DATABASE_URL is required for analysis locks');

    // A dedicated connection keeps the application's Prisma pool available during the work.
    // A transaction-scoped lock also works with PgBouncer in transaction mode.
    const client = new Client({ connectionString, connectionTimeoutMillis: 5_000, query_timeout: 5_000 });
    let connectionError: Error | undefined;
    client.on('error', (error) => { connectionError = error; });

    let transactionStarted = false;
    try {
      let acquired: boolean;
      try {
        await client.connect();
        await client.query('BEGIN');
        transactionStarted = true;
        const result = await client.query<{ acquired: boolean }>(
          'SELECT pg_try_advisory_xact_lock(hashtextextended($1::text, 0::bigint)) AS acquired',
          [`verity:article-analysis:${articleId}`]
        );
        acquired = result.rows[0]?.acquired === true;
      } catch (error) {
        throw new DatabaseError('Failed to acquire article analysis lock', error as Error);
      }

      if (!acquired) return { acquired: false };
      const value = await work();
      if (connectionError) throw new DatabaseError('Lost article analysis lock', connectionError);
      return { acquired: true, value };
    } finally {
      // Closing the connection also releases the lock if a ROLLBACK cannot be delivered.
      if (transactionStarted) await client.query('ROLLBACK').catch(() => undefined);
      await client.end();
    }
  }

  async saveMany(articles: NewsArticle[]): Promise<void> {
    if (articles.length === 0) return;

    try {
      const categories = [...new Set(articles.map(a => a.category))];
      const urls = articles.map(a => a.url.substring(0, 60));

      console.log(`[Repository] Ejecutando UPSERT para ${articles.length} articulos`);
      console.log(`[Repository] Categorias: ${categories.join(', ')}`);
      console.log(`[Repository] Primeras URLs: ${urls.slice(0, 3).join(' | ')}...`);

      // Upserts individuales sin transaction: cada upsert es atómico por URL (unique constraint).
      // Evitamos el form callback de $transaction que mantiene una conexión abierta durante
      // todo el bucle (incompatible con Neon PgBouncer bajo alta concurrencia → P2028 timeout).
      // La ingesta es idempotente (upsert por URL), así que la atomicidad global no es necesaria.
      for (const article of articles) {
        const { where, update, create } = this.mapper.toUpsertData(article);
        // Feed refreshes may race with analysis, so only the create branch carries these fields.
        const suppliedAnalysis = [
          article.analysis,
          article.analyzedAt,
          article.summary,
          article.biasScore,
          article.internalReasoning,
        ].some((value) => value !== null);
        if (!suppliedAnalysis) {
          delete update.summary;
          delete update.biasScore;
          delete update.analysis;
          delete update.analyzedAt;
          delete update.internalReasoning;
        }
        await this.prisma.article.upsert({ where, update, create });
      }

      console.log(`[Repository] UPSERT completado exitosamente para ${articles.length} articulos`);
    } catch (error) {
      throw new DatabaseError(
        `Failed to save articles in batch: ${(error as Error).message}`,
        error as Error
      );
    }
  }

  async findById(id: string): Promise<NewsArticle | null> {
    try {
      const article = await this.prisma.article.findUnique({
        where: { id },
      });

      if (!article) return null;

      return this.mapper.toDomain(article);
    } catch (error) {
      throw new DatabaseError(
        `Failed to find article by ID: ${(error as Error).message}`,
        error as Error
      );
    }
  }

  async findByUrl(url: string): Promise<NewsArticle | null> {
    try {
      const article = await this.prisma.article.findUnique({
        where: { url },
      });

      if (!article) return null;

      return this.mapper.toDomain(article);
    } catch (error) {
      throw new DatabaseError(
        `Failed to find article by URL: ${(error as Error).message}`,
        error as Error
      );
    }
  }

  async findBySourceAndDateRange(
    source: string,
    startDate: Date,
    endDate: Date
  ): Promise<NewsArticle[]> {
    try {
      const articles = await this.prisma.article.findMany({
        where: {
          source,
          publishedAt: {
            gte: startDate,
            lte: endDate,
          },
        },
        orderBy: {
          publishedAt: 'desc',
        },
      });

      return articles.map((article) => this.mapper.toDomain(article));
    } catch (error) {
      throw new DatabaseError(
        `Failed to find articles by source and date range: ${(error as Error).message}`,
        error as Error
      );
    }
  }

  async existsByUrl(url: string): Promise<boolean> {
    try {
      const count = await this.prisma.article.count({
        where: { url },
      });

      return count > 0;
    } catch (error) {
      throw new DatabaseError(
        `Failed to check article existence: ${(error as Error).message}`,
        error as Error
      );
    }
  }

  async count(): Promise<number> {
    try {
      return await this.prisma.article.count();
    } catch (error) {
      throw new DatabaseError(
        `Failed to count articles: ${(error as Error).message}`,
        error as Error
      );
    }
  }

  async countFiltered(params: { category?: string; onlyFavorites?: boolean; userId?: string }): Promise<number> {
    try {
      // Per-user favorites: count from junction table
      if (params.onlyFavorites && params.userId) {
        return this.countFavoritesByUser(params.userId);
      }

      const where = this.buildWhereClause({ category: params.category });
      return await this.prisma.article.count({ where });
    } catch (error) {
      throw new DatabaseError(
        `Failed to count filtered articles: ${(error as Error).message}`,
        error as Error
      );
    }
  }

  async findUnanalyzed(limit: number): Promise<NewsArticle[]> {
    try {
      const articles = await this.prisma.article.findMany({
        where: {
          analyzedAt: null,
        },
        orderBy: {
          publishedAt: 'desc',
        },
        take: limit,
      });

      return articles.map((article) => this.mapper.toDomain(article));
    } catch (error) {
      throw new DatabaseError(
        `Failed to find unanalyzed articles: ${(error as Error).message}`,
        error as Error
      );
    }
  }

  async countAnalyzed(): Promise<number> {
    try {
      return await this.prisma.article.count({
        where: {
          analyzedAt: { not: null },
        },
      });
    } catch (error) {
      throw new DatabaseError(
        `Failed to count analyzed articles: ${(error as Error).message}`,
        error as Error
      );
    }
  }

  async getBiasDistribution(): Promise<{ left: number; neutral: number; right: number }> {
    try {
      const articles = await this.prisma.article.findMany({
        where: {
          analyzedAt: { not: null },
          biasScore: { not: null },
        },
        select: {
          biasScore: true,
        },
      });

      const distribution = { left: 0, neutral: 0, right: 0 };

      articles.forEach((article) => {
        const bias = article.biasScore ?? 0.5;
        if (bias < 0.4) {
          distribution.left++;
        } else if (bias > 0.6) {
          distribution.right++;
        } else {
          distribution.neutral++;
        }
      });

      return distribution;
    } catch (error) {
      throw new DatabaseError(
        `Failed to get bias distribution: ${(error as Error).message}`,
        error as Error
      );
    }
  }

  /**
   * Find all articles with pagination and optional filtering.
   * When userId is provided and onlyFavorites=true, uses the Favorite junction table.
   * When userId is provided without onlyFavorites, enriches articles with per-user isFavorite.
   *
   * Sprint 18.3: Implements Round Robin source interleaving to avoid "clumping" effect.
   */
  async findAll(params: FindAllParams): Promise<NewsArticle[]> {
    const { limit, offset, category, onlyFavorites, userId } = params;

    try {
      // Per-user favorites: query from junction table (no interleaving)
      if (onlyFavorites && userId) {
        return this.findFavoritesByUser(userId, limit, offset);
      }

      const where = this.buildWhereClause({ category });

      console.log(`[Repository.findAll] Query params:`, { limit, offset, category, onlyFavorites, userId: userId ? '***' : undefined });

      // =========================================================================
      // SPRINT 18.3: SOURCE INTERLEAVING (Round Robin) - UX Improvement
      // Sprint 34 FIX: Only apply round robin on first page (offset=0)
      // =========================================================================
      // PROBLEMA: Articles from the same source appear clustered together,
      // creating a "clumping" effect that reduces perceived variety.
      //
      // SOLUCIÓN: Fetch more articles than requested, group by source,
      // and interleave them using Round Robin algorithm.
      //
      // BENEFICIO: Users see a diverse mix of sources, improving UX and
      // perceived content variety while maintaining chronological relevance.
      //
      // BUG FIX (Sprint 34): Round robin + buffer causes duplicates in pagination.
      // SOLUTION: Only apply round robin on first page (offset=0).
      // Subsequent pages use normal pagination to avoid overlap.
      // =========================================================================

      // Sprint 34: Skip round robin for pagination (offset > 0)
      const useRoundRobin = offset === 0;

      // 1. BUFFER: Fetch 3x more articles (minimum 60) for diversity (only on first page)
      const bufferSize = useRoundRobin ? Math.max(limit * 3, 60) : limit;

      const articles = await this.prisma.article.findMany({
        where,
        orderBy: {
          publishedAt: 'desc',
        },
        take: bufferSize,
        skip: offset,
      });

      console.log(`[Repository.findAll] Fetched ${articles.length} articles (buffer=${bufferSize}, roundRobin=${useRoundRobin})`);

      if (articles.length === 0) {
        return [];
      }

      let finalArticles: typeof articles;

      if (useRoundRobin) {
        // FIRST PAGE: Apply round robin interleaving for source diversity
        // 2. GROUP BY SOURCE: Maintain chronological order within each group
        const sourceGroups = new Map<string, typeof articles>();

        for (const article of articles) {
          const source = article.source;
          if (!sourceGroups.has(source)) {
            sourceGroups.set(source, []);
          }
          sourceGroups.get(source)!.push(article);
        }

        console.log(`[Repository.findAll] Grouped into ${sourceGroups.size} sources:`,
          Array.from(sourceGroups.entries()).map(([src, arts]) => `${src}:${arts.length}`).join(', ')
        );

        // 3. ROUND ROBIN INTERLEAVING: Mix sources evenly
        const interleavedArticles: typeof articles = [];
        const sourceIterators = Array.from(sourceGroups.values());
        let round = 0;

        while (interleavedArticles.length < limit && sourceIterators.some(group => group.length > 0)) {
          for (const group of sourceIterators) {
            if (interleavedArticles.length >= limit) break;

            if (group.length > 0) {
              const article = group.shift()!; // Take first (most recent in this source)
              interleavedArticles.push(article);
            }
          }
          round++;
        }

        console.log(`[Repository.findAll] Interleaved ${interleavedArticles.length} articles in ${round} rounds`);
        finalArticles = interleavedArticles;
      } else {
        // SUBSEQUENT PAGES: Normal pagination (no round robin to avoid duplicates)
        finalArticles = articles.slice(0, limit);
        console.log(`[Repository.findAll] Using normal pagination (no round robin)`);
      }

      // 4. CONVERT TO DOMAIN ENTITIES
      let domainArticles = finalArticles.map((article) => this.mapper.toDomain(article));

      // Enrich with per-user favorite status
      if (userId && domainArticles.length > 0) {
        domainArticles = await this.enrichWithUserFavorites(domainArticles, userId);
      } else {
        // No user = all isFavorite = false
        domainArticles = domainArticles.map(a =>
          NewsArticle.reconstitute({ ...a.toJSON(), isFavorite: false })
        );
      }

      return domainArticles;
    } catch (error) {
      throw new DatabaseError(
        `Failed to find articles: ${(error as Error).message}`,
        error as Error
      );
    }
  }

  async findByIds(ids: string[]): Promise<NewsArticle[]> {
    if (ids.length === 0) return [];

    try {
      const articles = await this.prisma.article.findMany({
        where: {
          id: { in: ids },
        },
      });

      return articles.map((article) => this.mapper.toDomain(article));
    } catch (error) {
      throw new DatabaseError(
        `Failed to find articles by IDs: ${(error as Error).message}`,
        error as Error
      );
    }
  }

  /**
   * @deprecated Use toggleFavoriteForUser instead
   */
  async toggleFavorite(id: string): Promise<NewsArticle | null> {
    try {
      const article = await this.prisma.article.findUnique({
        where: { id },
      });

      if (!article) return null;

      const updated = await this.prisma.article.update({
        where: { id },
        data: {
          isFavorite: !article.isFavorite,
          updatedAt: new Date(),
        },
      });

      return this.mapper.toDomain(updated);
    } catch (error) {
      throw new DatabaseError(
        `Failed to toggle favorite: ${(error as Error).message}`,
        error as Error
      );
    }
  }

  // =========================================================================
  // PER-USER FAVORITES (Favorite junction table)
  // =========================================================================

  async toggleFavoriteForUser(userId: string, articleId: string): Promise<boolean> {
    try {
      const existing = await this.prisma.favorite.findUnique({
        where: { userId_articleId: { userId, articleId } },
      });

      if (existing) {
        await this.prisma.favorite.delete({
          where: { userId_articleId: { userId, articleId } },
        });
        console.log(`   [Favorites] Usuario ${userId.substring(0, 8)}... QUITÓ favorito: ${articleId.substring(0, 8)}...`);
        return false;
      } else {
        await this.prisma.favorite.create({
          data: { userId, articleId },
        });
        console.log(`   [Favorites] Usuario ${userId.substring(0, 8)}... AGREGÓ favorito: ${articleId.substring(0, 8)}...`);
        return true;
      }
    } catch (error) {
      throw new DatabaseError(
        `Failed to toggle favorite for user: ${(error as Error).message}`,
        error as Error
      );
    }
  }

  async addFavoriteForUser(userId: string, articleId: string, unlocked = false): Promise<void> {
    try {
      await this.prisma.favorite.upsert({
        where: { userId_articleId: { userId, articleId } },
        update: {
          // If already exists, update unlocked status (e.g., user first liked, then analyzed)
          unlockedAnalysis: unlocked,
        },
        create: {
          userId,
          articleId,
          unlockedAnalysis: unlocked,
        },
      });
      console.log(`   [Favorites] ${unlocked ? 'Análisis desbloqueado' : 'Favorito'} para usuario ${userId.substring(0, 8)}...`);
    } catch (error) {
      throw new DatabaseError(
        `Failed to add favorite for user: ${(error as Error).message}`,
        error as Error
      );
    }
  }

  async getUserFavoriteArticleIds(userId: string, articleIds: string[]): Promise<Set<string>> {
    try {
      if (articleIds.length === 0) return new Set();

      const favorites = await this.prisma.favorite.findMany({
        where: {
          userId,
          articleId: { in: articleIds },
        },
        select: { articleId: true },
      });

      return new Set(favorites.map(f => f.articleId));
    } catch (error) {
      throw new DatabaseError(
        `Failed to get user favorite IDs: ${(error as Error).message}`,
        error as Error
      );
    }
  }

  async getUserUnlockedArticleIds(userId: string, articleIds: string[]): Promise<Set<string>> {
    try {
      if (articleIds.length === 0) return new Set();

      const favorites = await this.prisma.favorite.findMany({
        where: {
          userId,
          articleId: { in: articleIds },
          unlockedAnalysis: true, // Only articles with unlocked analysis
        },
        select: { articleId: true },
      });

      return new Set(favorites.map(f => f.articleId));
    } catch (error) {
      throw new DatabaseError(
        `Failed to get user unlocked article IDs: ${(error as Error).message}`,
        error as Error
      );
    }
  }

  async findFavoritesByUser(userId: string, limit: number, offset: number): Promise<NewsArticle[]> {
    try {
      const favorites = await this.prisma.favorite.findMany({
        where: { userId },
        include: { article: true },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      });

      console.log(`[Repository] Favorites for user ${userId.substring(0, 8)}...: ${favorites.length} found`);

      return favorites.map(f => {
        const article = this.mapper.toDomain(f.article);
        // Mark as favorite since it's in the user's favorites list
        return NewsArticle.reconstitute({ ...article.toJSON(), isFavorite: true });
      });
    } catch (error) {
      throw new DatabaseError(
        `Failed to find favorites by user: ${(error as Error).message}`,
        error as Error
      );
    }
  }

  async countFavoritesByUser(userId: string): Promise<number> {
    try {
      return await this.prisma.favorite.count({
        where: { userId },
      });
    } catch (error) {
      throw new DatabaseError(
        `Failed to count favorites by user: ${(error as Error).message}`,
        error as Error
      );
    }
  }

  // =========================================================================
  // PRIVATE HELPERS
  // =========================================================================

  /**
   * Enrich articles with per-user favorite status from junction table
   */
  private async enrichWithUserFavorites(articles: NewsArticle[], userId: string): Promise<NewsArticle[]> {
    const articleIds = articles.map(a => a.id);
    const favoriteIds = await this.getUserFavoriteArticleIds(userId, articleIds);

    return articles.map(article => {
      const isFav = favoriteIds.has(article.id);
      return NewsArticle.reconstitute({ ...article.toJSON(), isFavorite: isFav });
    });
  }

  /**
   * Build Prisma where clause from filter params.
   * NOTE: onlyFavorites removed - per-user favorites now handled by junction table queries.
   */
  private buildWhereClause(params: {
    category?: string;
  }): Prisma.ArticleWhereInput {
    const where: Prisma.ArticleWhereInput = {};

    if (params.category) {
      where.OR = [
        {
          category: {
            equals: params.category,
            mode: 'insensitive',
          },
        },
        {
          category: {
            contains: params.category,
            mode: 'insensitive',
          },
        },
      ];
    }

    return where;
  }

  /**
   * Interleave articles by source using round-robin and then apply pagination.
   * This keeps source variety while preserving chronological order per source.
   */
  private interleaveBySource<T extends { source: string }>(
    articles: T[],
    limit: number,
    offset: number
  ): T[] {
    if (articles.length === 0 || limit <= 0) {
      return [];
    }

    const targetSize = offset + limit;
    const sourceGroups = new Map<string, T[]>();

    for (const article of articles) {
      if (!sourceGroups.has(article.source)) {
        sourceGroups.set(article.source, []);
      }
      sourceGroups.get(article.source)!.push(article);
    }

    const interleaved: T[] = [];
    const sourceIterators = Array.from(sourceGroups.values());

    while (interleaved.length < targetSize && sourceIterators.some(group => group.length > 0)) {
      for (const group of sourceIterators) {
        if (interleaved.length >= targetSize) break;
        if (group.length > 0) {
          interleaved.push(group.shift()!);
        }
      }
    }

    return interleaved.slice(offset, targetSize);
  }

  // =========================================================================
  // SEARCH (Sprint 19: Waterfall Search Engine)
  // =========================================================================

  /**
   * Normalize text by removing accents/diacritics
   * This allows "andalucia" to match "Andalucía", "jose" to match "José", etc.
   *
   * SPRINT 19.3.1 - ACCENT-INSENSITIVE SEARCH
   */
  private normalizeText(text: string | null | undefined): string {
    if (typeof text !== 'string') {
      return '';
    }

    const trimmed = text.trim();
    if (trimmed.length === 0) {
      return '';
    }

    return trimmed
      .normalize('NFD') // Decompose accented characters
      .replace(/[\u0300-\u036f]/g, '') // Remove diacritics
      .toLowerCase();
  }

  /**
   * Generate common Spanish accent variants for a normalized term
   * Example: "andalucia" → ["andalucia", "andalucía", "andalucìa", ...]
   *
   * SPRINT 19.3.1 - ACCENT VARIANTS for robust search
   */
  private generateAccentVariants(normalizedTerm: string): string[] {
    const variants = [normalizedTerm]; // Always include the normalized version

    // Common Spanish vowel substitutions: a→á, e→é, i→í, o→ó, u→ú, u→ü
    const accentMap: Record<string, string[]> = {
      'a': ['á', 'à', 'ä'],
      'e': ['é', 'è', 'ë'],
      'i': ['í', 'ì', 'ï'],
      'o': ['ó', 'ò', 'ö'],
      'u': ['ú', 'ù', 'ü'],
      'n': ['ñ'],
    };

    // For each vowel in the term, generate a variant with accent
    for (let i = 0; i < normalizedTerm.length; i++) {
      const char = normalizedTerm[i];
      const accents = accentMap[char];

      if (accents) {
        // Generate variants with this character accented
        for (const accentedChar of accents) {
          const variant = normalizedTerm.substring(0, i) + accentedChar + normalizedTerm.substring(i + 1);
          variants.push(variant);
        }
      }
    }

    return variants;
  }

  /**
   * Search articles using Multi-Term Tokenized Search (Case + Accent Insensitive)
   *
   * SPRINT 19.3 - TOKENIZATION: Flexible multi-word search
   * - Splits query into individual terms (words)
   * - Returns articles that contain ALL terms (in any order, in any field)
   * - Much more flexible than exact phrase matching
   *
   * SPRINT 19.3.1 - ACCENT INSENSITIVE:
   * - "andalucia" matches "Andalucía"
   * - "jose" matches "José"
   * - Uses two-phase approach: normalized search + original fallback
   *
   * Example:
   *   Query: "inundaciones andalucia"
   *   - Finds articles containing both "inundaciones" AND "andalucia/Andalucía"
   *   - Words can be in title, summary, or content
   *   - Order doesn't matter
   */
  async searchArticles(query: string, limit: number, userId?: string): Promise<NewsArticle[]> {
    try {
      if (!query || query.trim().length === 0) {
        return [];
      }

      const trimmedQuery = query.trim();

      // =========================================================================
      // SPRINT 19.3: TOKENIZATION - Split query into individual terms
      // =========================================================================
      const terms = trimmedQuery.split(/\s+/).filter(term => term.length > 0);

      // SPRINT 19.3.1: Normalize terms to remove accents
      const normalizedTerms = terms.map(term => this.normalizeText(term));

      console.log(`[Repository.searchArticles] 🔎 Query: "${trimmedQuery}"`);
      console.log(`[Repository.searchArticles]    📝 Tokenized into ${terms.length} terms:`, terms);
      console.log(`[Repository.searchArticles]    🔤 Normalized terms:`, normalizedTerms);
      console.log(`[Repository.searchArticles]    👤 User: ${userId ? '***' : 'anonymous'}`);

      // =========================================================================
      // SPRINT 19.3.1: SIMPLIFIED ACCENT-INSENSITIVE SEARCH
      // =========================================================================
      // Strategy: For each term, search BOTH the original AND common accent variants
      // This is simpler and more reliable than using PostgreSQL unaccent()
      // =========================================================================

      const whereConditions = terms.map((term) => {
        const normalizedTerm = this.normalizeText(term);
        const searchFields = ['title', 'description', 'summary', 'content'] as const;

        // Generate common accent variants for Spanish
        const variants = this.generateAccentVariants(normalizedTerm);

        // For each field, search all variants (original + normalized + variants)
        const fieldConditions = searchFields.flatMap(field =>
          variants.map(variant => ({
            [field]: { contains: variant, mode: 'insensitive' as const }
          }))
        );

        return { OR: fieldConditions };
      });

      // MULTI-TERM TOKENIZED SEARCH: All terms must match
      const articles = await this.prisma.article.findMany({
        where: {
          AND: whereConditions, // Article must contain ALL terms
        },
        orderBy: {
          publishedAt: 'desc', // Most recent first
        },
        take: limit,
      });

      console.log(`[Repository.searchArticles] ✅ Multi-term search found ${articles.length} results`);

      if (articles.length === 0) {
        console.warn(`[Repository.searchArticles] ⚠️ NO RESULTS for query: "${trimmedQuery}"`);
        console.warn(`[Repository.searchArticles]    💡 Hint: Try fewer or more general terms`);
      } else {
        console.log(`[Repository.searchArticles] 📰 First result: "${articles[0].title.substring(0, 60)}..."`);
      }

      if (articles.length === 0) {
        return [];
      }

      // Convert to domain entities
      let domainArticles = articles.map((article) => this.mapper.toDomain(article));

      // Enrich with per-user favorite status if userId provided
      if (userId && domainArticles.length > 0) {
        domainArticles = await this.enrichWithUserFavorites(domainArticles, userId);
      } else {
        domainArticles = domainArticles.map(a =>
          NewsArticle.reconstitute({ ...a.toJSON(), isFavorite: false })
        );
      }

      return domainArticles;
    } catch (error) {
      throw new DatabaseError(
        `Failed to search articles: ${(error as Error).message}`,
        error as Error
      );
    }
  }

  // =========================================================================
  // SPRINT 28 & 32: LOCAL NEWS SEARCH (Category-filtered + Progressive fallback)
  // =========================================================================

  /**
   * Helper: Query local articles by city name
   */
  private async queryCityArticles(city: string, limit: number): Promise<Prisma.ArticleGetPayload<{}>[]> {
    if (!city || city.trim().length === 0) {
      return [];
    }

    const normalized = this.normalizeText(city);
    const variants = this.generateAccentVariants(normalized);

    const searchFields = ['title', 'description', 'summary', 'content'] as const;
    const cityConditions = searchFields.flatMap(field =>
      variants.map(variant => ({
        [field]: { contains: variant, mode: 'insensitive' as const }
      }))
    );

    return this.prisma.article.findMany({
      where: {
        AND: [
          { category: { equals: 'local', mode: 'insensitive' } },
          { OR: cityConditions }
        ]
      },
      orderBy: { publishedAt: 'desc' },
      take: limit
    });
  }

  /**
   * Helper: Query local articles by province name
   */
  private async queryProvinceArticles(province: string, limit: number): Promise<Prisma.ArticleGetPayload<{}>[]> {
    if (!province || province.trim().length === 0) {
      return [];
    }

    const normalized = this.normalizeText(province);
    const variants = this.generateAccentVariants(normalized);

    const searchFields = ['title', 'description', 'summary', 'content'] as const;
    const provinceConditions = searchFields.flatMap(field =>
      variants.map(variant => ({
        [field]: { contains: variant, mode: 'insensitive' as const }
      }))
    );

    return this.prisma.article.findMany({
      where: {
        AND: [
          { category: { equals: 'local', mode: 'insensitive' } },
          { OR: provinceConditions }
        ]
      },
      orderBy: { publishedAt: 'desc' },
      take: limit
    });
  }

  /**
   * Search articles in the 'local' category with progressive fallback.
   *
   * SPRINT 32 vNext: Progressive fallback strategy
   * - LEVEL 1: Try city search (if >= MIN_RESULTS, return with scopeUsed: 'city')
   * - LEVEL 2: Try province search (if >= MIN_RESULTS, return with scopeUsed: 'province')
   * - LEVEL 3: Fallback to all local articles (scopeUsed: 'general')
   */
  async searchLocalArticles(
    location: ParsedLocation,
    limit: number,
    offset: number,
    userId?: string
  ): Promise<{ articles: NewsArticle[]; scopeUsed: 'city' | 'province' | 'region' | 'general' }> {
    try {
      // Sprint 37: lowered from 8 → 5 to be more permissive with smaller cities
      const MIN_RESULTS = 5;
      const bufferSize = Math.max((offset + limit) * 3, 60);

      console.log(`[Repository.searchLocalArticles] 📍 Location:`, location);

      // LEVEL 1: Try city search
      let candidates = await this.queryCityArticles(location.city, bufferSize);
      console.log(`[Repository.searchLocalArticles]    🏙️  City "${location.city}": ${candidates.length} results`);

      if (candidates.length >= MIN_RESULTS) {
        const articles = this.interleaveBySource(candidates, limit, offset);
        let domainArticles = articles.map(a => this.mapper.toDomain(a));

        if (userId && domainArticles.length > 0) {
          domainArticles = await this.enrichWithUserFavorites(domainArticles, userId);
        } else {
          domainArticles = domainArticles.map(a =>
            NewsArticle.reconstitute({ ...a.toJSON(), isFavorite: false })
          );
        }

        return { articles: domainArticles, scopeUsed: 'city' };
      }

      // LEVEL 2: Try province search
      if (location.province) {
        candidates = await this.queryProvinceArticles(location.province, bufferSize);
        console.log(`[Repository.searchLocalArticles]    🗺️  Province "${location.province}": ${candidates.length} results`);

        if (candidates.length >= MIN_RESULTS) {
          const articles = this.interleaveBySource(candidates, limit, offset);
          let domainArticles = articles.map(a => this.mapper.toDomain(a));

          if (userId && domainArticles.length > 0) {
            domainArticles = await this.enrichWithUserFavorites(domainArticles, userId);
          } else {
            domainArticles = domainArticles.map(a =>
              NewsArticle.reconstitute({ ...a.toJSON(), isFavorite: false })
            );
          }

          return { articles: domainArticles, scopeUsed: 'province' };
        }
      }

      // LEVEL 3: Fallback to all local articles
      console.log(`[Repository.searchLocalArticles]    🌍 Fallback: returning all local articles`);
      candidates = await this.prisma.article.findMany({
        where: { category: { equals: 'local', mode: 'insensitive' } },
        orderBy: { publishedAt: 'desc' },
        take: bufferSize
      });

      const articles = this.interleaveBySource(candidates, limit, offset);
      let domainArticles = articles.map(a => this.mapper.toDomain(a));

      if (userId && domainArticles.length > 0) {
        domainArticles = await this.enrichWithUserFavorites(domainArticles, userId);
      } else {
        domainArticles = domainArticles.map(a =>
          NewsArticle.reconstitute({ ...a.toJSON(), isFavorite: false })
        );
      }

      return { articles: domainArticles, scopeUsed: 'general' };
    } catch (error) {
      throw new DatabaseError(
        `Failed to search local articles: ${(error as Error).message}`,
        error as Error
      );
    }
  }

  async countLocalArticles(city: string): Promise<number> {
    try {
      if (!city || city.trim().length === 0) {
        return 0;
      }

      const trimmedCity = city.trim();
      const normalizedCity = this.normalizeText(trimmedCity);
      const cityVariants = this.generateAccentVariants(normalizedCity);
      const searchFields = ['title', 'description', 'summary', 'content'] as const;
      const cityConditions = searchFields.flatMap(field =>
        cityVariants.map(variant => ({
          [field]: { contains: variant, mode: 'insensitive' as const }
        }))
      );

      const filteredCount = await this.prisma.article.count({
        where: {
          AND: [
            {
              category: {
                equals: 'local',
                mode: 'insensitive',
              },
            },
            { OR: cityConditions },
          ],
        },
      });

      if (filteredCount > 0) {
        return filteredCount;
      }

      // Fallback count aligned with searchLocalArticles fallback behavior
      return await this.prisma.article.count({
        where: {
          category: {
            equals: 'local',
            mode: 'insensitive',
          },
        },
      });
    } catch (error) {
      throw new DatabaseError(
        `Failed to count local articles: ${(error as Error).message}`,
        error as Error
      );
    }
  }

}
