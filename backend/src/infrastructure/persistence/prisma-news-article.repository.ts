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
import { articleCategoryWhere, articleCategorySql } from './article-category-filter';

export class PrismaNewsArticleRepository implements INewsArticleRepository {
  private readonly mapper = new ArticleMapper();

  constructor(private readonly prisma: PrismaClient) {}

  async save(article: NewsArticle): Promise<void> {
    try {
      await this.upsertArticle(this.mapper.toUpsertData(article));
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
        // Ingestion is not authoritative for extracted bodies, paywall decisions or favorites.
        // Metadata-only refreshes must not undo those independently persisted decisions.
        delete update.content;
        delete update.accessStatus;
        delete update.accessReason;
        delete update.analysisBlocked;
        delete update.isFavorite;
        if (article.description === null) delete update.description;
        // A feed without a photo must not erase one recovered from another feed.
        if (article.urlToImage === null) delete update.urlToImage;
        await this.upsertArticle({ where, update, create });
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

      const articles = await this.findRankedPage(articleCategorySql(category), limit, offset);
      let domainArticles = articles.map(article => this.mapper.toDomain(article));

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
        orderBy: [{ createdAt: 'desc' }, { articleId: 'asc' }],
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
    return articleCategoryWhere(params.category);
  }

  /** One source sequence for every page, including sources outside the old first-page buffer. */
  private async findRankedPage(predicate: Prisma.Sql, limit: number, offset: number): Promise<Prisma.ArticleGetPayload<{}>[]> {
    const page = await this.prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      WITH ranked AS (
        SELECT a.id,
          ROW_NUMBER() OVER source_order AS source_rank,
          FIRST_VALUE(a."publishedAt") OVER source_order AS source_newest,
          FIRST_VALUE(a.id) OVER source_order AS source_first_id
        FROM articles a
        WHERE ${predicate}
        WINDOW source_order AS (PARTITION BY a.source ORDER BY a."publishedAt" DESC, a.id ASC)
      )
      SELECT id FROM ranked
      ORDER BY source_rank ASC, source_newest DESC, source_first_id ASC, id ASC
      LIMIT ${limit} OFFSET ${offset}
    `);
    if (!page.length) return [];
    const rows = await this.prisma.article.findMany({ where: { id: { in: page.map(row => row.id) } } });
    const byId = new Map(rows.map(row => [row.id, row]));
    return page.flatMap(row => {
      const article = byId.get(row.id);
      return article ? [article] : [];
    });
  }

  private async upsertArticle(data: ReturnType<ArticleMapper['toUpsertData']>): Promise<void> {
    try {
      await this.prisma.article.upsert(data);
    } catch (error) {
      const conflict = error as { code?: string; meta?: { target?: unknown } };
      const target = conflict?.meta?.target;
      // Nested writes can race when two feeds first create the same URL.
      // Retry the database upsert once; membership inserts remain idempotent.
      if (conflict?.code !== 'P2002' || !(Array.isArray(target) ? target.includes('url') : target === 'articles_url_key')) throw error;
      await this.prisma.article.upsert(data);
    }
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

  private localFilters(term?: string): { where: Prisma.ArticleWhereInput; sql: Prisma.Sql } {
    if (!term?.trim()) return { where: articleCategoryWhere('local'), sql: articleCategorySql('local') };
    const variants = this.generateAccentVariants(this.normalizeText(term));
    const fields = ['title', 'description', 'summary', 'content'] as const;
    return {
      where: { AND: [articleCategoryWhere('local'), { OR: fields.flatMap(field => variants.map(value => ({
        [field]: { contains: value, mode: 'insensitive' as const },
      }))) }] },
      sql: Prisma.sql`${articleCategorySql('local')} AND (${Prisma.join(variants.map(value => {
        const pattern = '%' + value + '%';
        return Prisma.sql`(a.title ILIKE ${pattern} OR a.description ILIKE ${pattern} OR a.summary ILIKE ${pattern} OR a.content ILIKE ${pattern})`;
      }), ' OR ')})`,
    };
  }

  private async localScope(location: ParsedLocation) {
    for (const [scopeUsed, term] of [['city', location.city], ['province', location.province]] as const) {
      if (!term?.trim()) continue;
      const filters = this.localFilters(term);
      const total = await this.prisma.article.count({ where: filters.where });
      if (total >= 5) return { ...filters, scopeUsed, total };
    }
    const filters = this.localFilters();
    return { ...filters, scopeUsed: 'general' as const, total: await this.prisma.article.count({ where: filters.where }) };
  }

  async searchLocalArticles(
    location: ParsedLocation,
    limit: number,
    offset: number,
    userId?: string
  ): Promise<{ articles: NewsArticle[]; scopeUsed: 'city' | 'province' | 'region' | 'general'; total: number }> {
    try {
      const scope = await this.localScope(location);
      const rows = await this.findRankedPage(scope.sql, limit, offset);
      let articles = rows.map(row => this.mapper.toDomain(row));
      if (userId && articles.length) articles = await this.enrichWithUserFavorites(articles, userId);
      else articles = articles.map(article => NewsArticle.reconstitute({ ...article.toJSON(), isFavorite: false }));
      return { articles, scopeUsed: scope.scopeUsed, total: scope.total };
    } catch (error) {
      throw new DatabaseError(`Failed to search local articles: ${(error as Error).message}`, error as Error);
    }
  }

  async countLocalArticles(city: string): Promise<number> {
    try {
      if (!city?.trim()) return 0;
      return (await this.localScope({ city })).total;
    } catch (error) {
      throw new DatabaseError(`Failed to count local articles: ${(error as Error).message}`, error as Error);
    }
  }
}
