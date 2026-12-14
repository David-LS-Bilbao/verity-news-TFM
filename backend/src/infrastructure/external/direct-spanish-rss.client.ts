import { identifyPublisher } from '../../domain/services/publisher-identity';
/**
 * Direct Spanish RSS Client (Infrastructure Layer)
 * Fetches news from direct RSS feeds of major Spanish media outlets
 * Uses clean URLs (no Google News redirects) for better metadata extraction
 */

import Parser from 'rss-parser';
import { fetchRssXml, validateRssUrl } from '../../../../tools/admin/rss.cjs';
import * as cheerio from 'cheerio';
import { normalizeArticleImageUrl } from './article-image-url';
import { isAllowedFeedCategory } from '../../domain/services/feed-category-policy';
import {
  INewsAPIClient,
  NewsAPIArticle,
  FetchNewsParams,
  FetchNewsResult,
} from '../../domain/services/news-api-client.interface';
import { InfrastructureError } from '../../domain/errors/infrastructure.error';

/**
 * Spanish media RSS feeds organized by category
 * Extended list with 60+ feeds for maximum coverage and ideological balance
 * FEATURE: RSS AUTO-DISCOVERY (Sprint 9) - Base catalog of Spanish media
 */
const RSS_SOURCES: Record<string, string[]> = {
  // 1. GENERAL - CATEGORÍA INDEPENDIENTE (SOLO PORTADAS PRINCIPALES)
  // ✅ CAMBIO FEB 2026: 'general' YA NO es agregador, solo contiene noticias de portadas
  // Separación estricta: NO mezclar con secciones específicas (internacional, política, etc.)
  general: [
    'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/portada', // Portada principal
    'https://e00-elmundo.uecdn.es/elmundo/rss/portada.xml', // Portada principal
    'https://www.20minutos.es/rss/', // Portada principal
    'https://www.abc.es/rss/2.0/portada', // Portada principal
    'https://www.lavanguardia.com/rss/home.xml', // Portada principal
    'https://www.eldiario.es/rss/', // Portada principal
  ],

  // 2. ECONOMÍA (TOP 10)
  economia: [
    'https://www.eleconomista.es/rss/rss-portada.php',
    'https://feeds.elpais.com/mrss-s/pages/ep/site/cincodias.elpais.com/portada',
    'https://e00-expansion.uecdn.es/rss/portada.xml',
    'https://www.elespanol.com/rss/invertia',
    'https://www.bolsamania.com/rss/rss_bolsamania.xml',
    'https://www.capitalradio.es/rss',
    'https://www.lainformacion.com/rss/',
    'https://www.merca2.es/feed/',
    'https://www.emprendedores.es/feed/',
    'https://www.businessinsider.es/rss',
  ],

  // 3. DEPORTES (TOP 8 - FEEDS VERIFICADOS FEB 2026)
  deportes: [
    'https://e00-marca.uecdn.es/rss/portada.xml', // 68 items, actualizado
    'https://www.mundodeportivo.com/rss/home', // 149 items, 2h ago (URL corregida)
    'https://www.sport.es/es/rss/last-news/news.xml', // 50 items, tiempo real (URL corregida)
    'https://www.abc.es/rss/2.0/deportes/', // 25 items, tiempo real
    'https://www.lavanguardia.com/rss/deportes.xml', // 100 items, 1h ago
    'https://www.elespanol.com/rss/deportes', // 30 items, tiempo real
    'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/deportes/portada', // 29 items, 14h ago
    'https://www.20minutos.es/rss/deportes/', // 25 items, 11h ago
  ],

  // 4. TECNOLOGÍA (TOP 10)
  tecnologia: [
    'https://feeds.weblogssl.com/xataka2',
    'https://feeds.weblogssl.com/genbeta',
    'https://feeds.weblogssl.com/applesfera',
    'https://computerhoy.com/feed',
    'https://es.gizmodo.com/rss',
    'https://www.microsiervos.com/index.xml',
    'https://hipertextual.com/feed',
    'https://elchapuzasinformatico.com/feed/',
    'https://www.softonic.com/es/articulos/feed',
    'https://www.muycomputer.com/feed/',
  ],

  // 5. CIENCIA (TOP 8)
  ciencia: [
    'https://www.agenciasinc.es/feed/Ciencia',
    'https://www.muyinteresante.es/rss',
    'https://www.nationalgeographic.com.es/feeds/rss/',
    'https://www.investigacionyciencia.es/rss/noticias.xml',
    'https://www.efeverde.com/feed/',
    'https://naukas.com/feed/',
    'https://theconversation.com/es/articles.atom',
    'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/ciencia/portada',
  ],

  // 6. POLÍTICA (TOP 8)
  politica: [
    'https://www.europapress.es/rss/rss.aspx?ch=00066',
    'https://www.efe.com/efe/espana/politica/10002.xml',
    'https://www.eldiario.es/rss/politica/',
    'https://www.infolibre.es/rss/',
    'https://www.vozpopuli.com/rss',
    'https://theobjective.com/feed/',
    'https://www.moncloa.com/feed/',
    'https://www.elplural.com/rss.xml',
  ],

  // 7. INTERNACIONAL - SECCIÓN ESPECÍFICA (AMPLIADO FEB 2026)
  // ✅ Fuentes movidas desde 'general' para evitar contaminación
  internacional: [
    'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/internacional/portada',
    'https://e00-elmundo.uecdn.es/elmundo/rss/internacional.xml',
    'https://www.abc.es/rss/2.0/internacional/',
    'https://www.lavanguardia.com/rss/internacional.xml',
    'https://rss.elconfidencial.com/mundo/', // Añadido para cobertura internacional
    'https://www.elespanol.com/rss/mundo', // Añadido para cobertura internacional
  ],

  // 8. CULTURA (Heredado)
  cultura: [
    'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/cultura/portada',
    'https://www.20minutos.es/rss/cultura',
    'https://www.abc.es/rss/2.0/cultura/',
    'https://e00-elmundo.uecdn.es/elmundo/rss/cultura.xml',
  ],

  // 9. SALUD (Sprint 37 - feeds dedicados)
  salud: [
    'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/salud-y-bienestar/portada',
    'https://www.20minutos.es/rss/salud/',
    'https://www.abc.es/rss/2.0/salud/',
    'https://www.lavanguardia.com/rss/salud.xml',
    'https://www.elespanol.com/rss/ciencia/salud',
    'https://www.elmundo.es/ciencia-y-salud/salud.html?formato=RSS',
    'https://www.consumer.es/rss.xml',
    'https://www.webconsultas.com/rss.xml',
  ],

  // 10. ESPAÑA - Noticias nacionales (Sprint 37 - feeds dedicados)
  espana: [
    'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/espana/portada',
    'https://e00-elmundo.uecdn.es/elmundo/rss/espana.xml',
    'https://www.abc.es/rss/2.0/espana/',
    'https://www.lavanguardia.com/rss/politica.xml',
    'https://rss.elconfidencial.com/espana/',
    'https://www.eldiario.es/rss/politica/',
    'https://www.20minutos.es/rss/nacional/',
    'https://www.europapress.es/rss/rss.aspx?ch=00066',
  ],

  // 11. ENTRETENIMIENTO (Sprint 37 - feeds dedicados, más allá de cultura)
  entretenimiento: [
    'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/television/portada',
    'https://www.20minutos.es/rss/television/',
    'https://www.abc.es/rss/2.0/play/',
    'https://e00-elmundo.uecdn.es/elmundo/rss/television.xml',
    'https://www.elespanol.com/rss/corazon',
    'https://www.formulatv.com/xml/formulatv.xml',
    'https://www.vanitatis.elconfidencial.com/rss/',
  ],
};

/**
 * Available categories for fetching news
 */
const CATEGORIES = Object.keys(RSS_SOURCES) as Array<keyof typeof RSS_SOURCES>;

/** Version-zero entries. The live catalogue overlays edits via effectiveFeeds(). */
export function getRssCatalog(): Array<{ category: string; url: string }> {
  return Object.entries(RSS_SOURCES).flatMap(([category, urls]) => urls.map(url => ({ category, url })));
}

/**
 * Map URL to source metadata
 * Extended with 60+ Spanish media outlets (Sprint 9)
 */
export function getSourceFromUrl(url: string): { name: string; id: string } {
  const parsed = new URL(url);
  if (parsed.hostname === 'feeds.weblogssl.com') {
    const brands: Record<string, { name: string; id: string }> = {
      '/xataka2': { name: 'Xataka', id: 'xataka' },
      '/genbeta': { name: 'Genbeta', id: 'genbeta' },
      '/applesfera': { name: 'Applesfera', id: 'applesfera' },
    };
    if (brands[parsed.pathname]) return brands[parsed.pathname];
  }
  if (parsed.hostname === 'feeds.elpais.com') {
    return parsed.pathname.includes('/cincodias.elpais.com/')
      ? { name: 'Cinco Días', id: 'cincodias' } : { name: 'El País', id: 'elpais' };
  }
  return identifyPublisher(url) || { name: 'Unknown', id: 'unknown' };
}

interface RssItem {
  title?: string;
  description?: string;
  link?: string;
  pubDate?: string;
  isoDate?: string;
  content?: string;
  'content:encoded'?: string;
  contentSnippet?: string;
  creator?: string;
  'dc:creator'?: string;
  mediaContent?: RssMediaEntry | RssMediaEntry[];
  mediaThumbnail?: RssMediaEntry | RssMediaEntry[];
  enclosure?: {
    url?: string;
    type?: string;
  };
}

interface RssMediaEntry {
  $?: {
    url?: string;
  };
  'media:thumbnail'?: RssMediaEntry[];
}

export class DirectSpanishRssClient implements INewsAPIClient {
  private parser: Parser;
  private readonly timeout: number = 10000;

  constructor(private readonly readXml: (url: string) => Promise<string> = fetchRssXml) {
    this.parser = new Parser({
      customFields: {
        item: [
          ['media:content', 'mediaContent'],
          ['media:thumbnail', 'mediaThumbnail'],
          ['dc:creator', 'creator'],
        ],
      },
      timeout: this.timeout,
    });
  }

  /**
   * Fetch news from multiple direct Spanish RSS feeds by category
   * @param params Search parameters (category or query field)
   * @returns FetchNewsResult with aggregated articles from multiple sources
   */
  async fetchTopHeadlines(params: FetchNewsParams): Promise<FetchNewsResult> {
    try {
      // Determine category: prioritize params.category, then params.query, then default to 'general'
      const category = this.resolveCategory(params.category || params.query);
      const feedUrls = RSS_SOURCES[category] || RSS_SOURCES.general;

      console.log(`[DirectSpanishRssClient] 📂 Category: ${category} (${feedUrls.length} sources)`);

      // Fetch all feeds for this category in parallel using Promise.allSettled
      const feedPromises = feedUrls.map((url) => {
        const source = getSourceFromUrl(url);
        return this.fetchSingleFeed(url, source.name, source.id);
      });

      const feedResults = await Promise.allSettled(feedPromises);

      // Aggregate articles from successful feeds with BALANCED DISTRIBUTION
      // Instead of taking all articles and sorting globally, we take N articles from each source
      // to ensure diversity across all sources
      const allArticles: NewsAPIArticle[] = [];
      let successfulFeeds = 0;
      const pageSize = params.pageSize || 20;

      // Calculate how many articles to take per source for balanced distribution
      // Sprint 38: Minimum raised from 2 → 15 to avoid missing fresh articles.
      // Section-specific feeds (espana, salud, entretenimiento) publish at ~5-10 articles/day.
      // With only 7 articles/source (old value for pageSize=50, 8 feeds), those 7 could all be
      // >15 hours old and already in the DB, yielding newArticles=0 despite fresh content existing
      // deeper in the feed. 15 per source gives a larger candidate pool before the global sort.
      const articlesPerSource = Math.max(15, Math.ceil(pageSize / feedUrls.length));

      feedResults.forEach((result: PromiseSettledResult<NewsAPIArticle[]>, index: number) => {
        const source = getSourceFromUrl(feedUrls[index]);
        if (result.status === 'fulfilled') {
          // Take only the N most recent articles from this source
          const recentArticles = result.value.slice(0, articlesPerSource);
          allArticles.push(...recentArticles);
          successfulFeeds++;
          console.log(
            `[DirectSpanishRssClient] ✅ ${source.name}: ${result.value.length} available, taking ${recentArticles.length}`
          );
        } else {
          console.warn(
            `[DirectSpanishRssClient] ⚠️ ${source.name} failed:`,
            result.reason?.message || 'Unknown error'
          );
        }
      });

      if (allArticles.length === 0) {
        throw new InfrastructureError(
          'All RSS feeds failed to fetch',
          new Error(`0/${feedUrls.length} feeds successful for category: ${category}`)
        );
      }

      // Sort by publication date (newest first) AFTER balancing sources
      allArticles.sort((a, b) => {
        const dateA = new Date(a.publishedAt).getTime();
        const dateB = new Date(b.publishedAt).getTime();
        return dateB - dateA;
      });

      // Final limit to pageSize (may have slightly more due to rounding)
      const articles = allArticles.filter(article => isAllowedFeedCategory(category, article.url)).slice(0, pageSize);

      console.log(
        `[DirectSpanishRssClient] 📊 Total: ${articles.length} articles from ${successfulFeeds}/${feedUrls.length} sources (${articlesPerSource} per source, ${category})`
      );

      return {
        status: 'ok',
        totalResults: articles.length,
        articles,
      };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to fetch from Spanish RSS feeds';
      throw new InfrastructureError(
        `Direct RSS fetch failed: ${message}`,
        error instanceof Error ? error : new Error(message)
      );
    }
  }

  /**
   * Fetch everything - same as top headlines for RSS feeds
   */
  async fetchEverything(params: FetchNewsParams): Promise<FetchNewsResult> {
    return this.fetchTopHeadlines(params);
  }

  /**
   * Get available categories
   */
  getCategories(): string[] {
    return CATEGORIES;
  }

  /**
   * Resolve category from query string
   * Maps common query terms to category keys
   */
  private resolveCategory(query?: string): string {
    if (!query) return 'general';

    const normalized = query.toLowerCase().trim();

    // Direct category match
    if (RSS_SOURCES[normalized]) return normalized;

    // Keyword mapping - Sprint 37: added espana, salud, entretenimiento as first-class categories
    const categoryMap: Record<string, string[]> = {
      espana: ['españa', 'espana', 'nacional', 'spain'],
      salud: ['salud', 'medicina', 'hospital', 'enfermedad', 'sanitario', 'health'],
      entretenimiento: ['entretenimiento', 'entertainment', 'televisión', 'television', 'famosos', 'celebrities', 'corazon'],
      deportes: ['deporte', 'futbol', 'fútbol', 'liga', 'baloncesto', 'tenis', 'f1'],
      economia: ['economía', 'dinero', 'bolsa', 'mercados', 'finanzas', 'empresas'],
      politica: ['política', 'gobierno', 'congreso', 'elecciones', 'partidos'],
      tecnologia: ['tecnología', 'tech', 'ia', 'inteligencia artificial', 'apps', 'móvil'],
      ciencia: ['ciencia', 'investigación', 'espacio', 'clima', 'descubrimiento'],
      cultura: ['cultura', 'cine', 'música', 'arte', 'libros', 'teatro', 'series', 'videojuegos', 'espectáculos', 'espectaculos'],
      internacional: ['internacional', 'mundo', 'global', 'europa', 'eeuu', 'asia'],
    };

    for (const [category, keywords] of Object.entries(categoryMap)) {
      if (keywords.some((kw) => normalized.includes(kw))) {
        return category;
      }
    }

    return 'general';
  }

  /**
   * Fetch and parse a single RSS feed
   * @param url RSS feed URL
   * @param sourceName Human-readable source name
   * @param sourceId Source identifier
   * @returns Array of NewsAPIArticle
   */
  async fetchSingleFeed(
    url: string,
    sourceName: string,
    sourceId: string,
    metrics?: { rejected: number },
  ): Promise<NewsAPIArticle[]> {
    try {
      const feed = await this.parser.parseString(await this.readXml(url));

      // Feed metadata is untrusted. Never turn a missing date into "published now"
      // or persist an empty/relative article link as an original source URL.
      const items = (feed.items || []).slice(0, 500);
      const accepted = items
        .filter((item) => {
          if (!item.title?.trim() || !item.link) return false;
          try {
            const original = new URL(item.link);
            original.hash = '';
            item.link = validateRssUrl(original.href);
          } catch { return false; }
          const date = item.isoDate || item.pubDate;
          return Boolean(date && Number.isFinite(Date.parse(date)));
        })
        .map((item) => this.transformRssItemToArticle(item, sourceName, sourceId));
      if (metrics) metrics.rejected = items.length - accepted.length;
      return accepted;
    } catch (error) {
      throw new InfrastructureError(
        `Failed to fetch ${sourceName}`,
        error instanceof Error ? error : new Error('Unknown error')
      );
    }
  }

  /**
   * Transform RSS item to NewsAPIArticle format
   * @param item RSS feed item
   * @param sourceName Source name
   * @param sourceId Source identifier
   * @returns NewsAPIArticle compatible object
   */
  private transformRssItemToArticle(
    item: RssItem,
    sourceName: string,
    sourceId: string
  ): NewsAPIArticle {
    // RSS feeds also embed their lead image in HTML instead of media fields.
    const imageCandidates: string[] = [];
    if (item.enclosure?.url && item.enclosure.type?.startsWith('image/')) {
      imageCandidates.push(item.enclosure.url);
    }

    const mediaContent = item.mediaContent;
    if (mediaContent) {
      const entries = Array.isArray(mediaContent) ? mediaContent : [mediaContent];
      for (const entry of entries) {
        for (const thumbnail of entry['media:thumbnail'] || []) {
          if (thumbnail.$?.url) imageCandidates.push(thumbnail.$.url);
        }
      }
      if (Array.isArray(mediaContent)) {
        imageCandidates.push(...mediaContent.map(entry => entry.$?.url).filter((url): url is string => Boolean(url)));
      } else {
        if (mediaContent.$?.url) imageCandidates.push(mediaContent.$.url);
      }
    }

    const mediaThumbnail = item.mediaThumbnail;
    if (mediaThumbnail) {
      if (Array.isArray(mediaThumbnail)) {
        imageCandidates.push(...mediaThumbnail.map(entry => entry.$?.url).filter((url): url is string => Boolean(url)));
      } else {
        if (mediaThumbnail.$?.url) imageCandidates.push(mediaThumbnail.$.url);
      }
    }

    let imageUrl = imageCandidates
      .map(value => normalizeArticleImageUrl(value, item.link || ''))
      .find((value): value is string => value !== null) ?? null;

    if (!imageUrl) for (const html of [item['content:encoded'], item.content, item.description]) {
      if (!html) continue;
      const $ = cheerio.load(html.slice(0, 100_000));
      $('img').each((_index, image) => {
        const width = Number($(image).attr('width'));
        const height = Number($(image).attr('height'));
        if ((width > 0 && width <= 2) || (height > 0 && height <= 2)) return;
        for (const attribute of ['src', 'data-src']) {
          const value = $(image).attr(attribute);
          if (!value) continue;
          imageUrl = normalizeArticleImageUrl(value, item.link || '');
          if (imageUrl) return false;
        }
        return undefined;
      });
      if (imageUrl) break;
    }

    return {
      title: item.title || 'Sin título',
      description: this.cleanDescription(item.description || item.contentSnippet || null),
      content: item.content || null,
      url: item.link || '', // Clean direct URL (no Google News redirect)
      urlToImage: imageUrl, // Remains null when the feed has no usable image.
      source: {
        id: sourceId,
        name: sourceName,
      },
      author: item['dc:creator'] || item.creator || null,
      publishedAt: item.isoDate || item.pubDate || '',
    };
  }

  /**
   * Clean HTML tags from description
   * @param description Raw description text
   * @returns Cleaned description
   */
  private cleanDescription(description: string | null): string | null {
    if (!description) return null;

    // Remove HTML tags
    let cleaned = description.replace(/<[^>]*>/g, '');

    // Decode HTML entities
    cleaned = cleaned
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&nbsp;/g, ' ')
      .replace(/&#039;/g, "'");

    // Trim and truncate to reasonable length
    cleaned = cleaned.trim();
    if (cleaned.length > 300) {
      cleaned = cleaned.substring(0, 297) + '...';
    }

    return cleaned || null;
  }
}
