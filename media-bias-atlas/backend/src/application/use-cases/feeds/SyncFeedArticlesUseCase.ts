import { IExternalFeedReader } from '../../contracts/IExternalFeedReader';
import { IArticleRepository } from '../../../domain/repositories/IArticleRepository';
import { IRssFeedRepository } from '../../../domain/repositories/IRssFeedRepository';

export interface SyncResult {
  feedId: string;
  checkedAt: string;
  fetched: number;
  inserted: number;
  skipped: number;
  status: 'success' | 'failed';
}

export class SyncFeedArticlesUseCase {

  constructor(
    private readonly rssFeedRepository: IRssFeedRepository,
    private readonly articleRepository: IArticleRepository,
    private readonly feedReader: IExternalFeedReader,
  ) {}

  async execute(feedId: string): Promise<SyncResult> {
    const feed = await this.rssFeedRepository.findById(feedId);
    
    if (!feed) {
      throw new Error(`Feed con id ${feedId} no encontrado`);
    }

    const now = new Date();
    const result: SyncResult = {
      feedId,
      checkedAt: now.toISOString(),
      fetched: 0,
      inserted: 0,
      skipped: 0,
      status: 'failed',
    };

    try {
      const parsedFeed = await this.feedReader.read(feed.url);
      
      const articlesToInsert = [];
      const items = parsedFeed.items || [];
      result.fetched = items.length;

      for (const item of items) {
        if (!item.title?.trim() || !item.link?.trim()) {
          result.skipped++;
          continue;
        }

        const normalizedUrl = item.link.trim();
        let articleUrl: URL;
        try { articleUrl = new URL(normalizedUrl); } catch { result.skipped++; continue; }
        if (!['http:', 'https:'].includes(articleUrl.protocol)) {
          result.skipped++;
          continue;
        }

        // A missing/invalid publication date must not be presented as "now".
        const dateText = item.isoDate || item.pubDate;
        const pubDate = dateText ? new Date(dateText) : null;
        if (!pubDate || !Number.isFinite(pubDate.getTime())) { result.skipped++; continue; }

        articlesToInsert.push({
          feedId: feed.id,
          title: item.title.trim(),
          url: normalizedUrl,
          publishedAt: pubDate
        });
      }

      if (articlesToInsert.length > 0) {
        const { count } = await this.articleRepository.saveManySkipDuplicates(articlesToInsert);
        result.inserted = count;
        result.skipped += (articlesToInsert.length - count);
      } else {
        // En caso todos los validos fallaran
        result.skipped += articlesToInsert.length;
      }
      
      result.status = 'success';
      
      // Marcar el feed como escaneado
      await this.rssFeedRepository.updateLastCheckedAt(feed.id, now);
      
      return result;

    } catch (error) {
      // Manejar silenciosamente XML rotos, caídas de red, timeout, etc.
      // Guardamos la marca de tiempo igual para no bombardear a la DB
      await this.rssFeedRepository.updateLastCheckedAt(feed.id, now);
      
      return result;
    }
  }
}
