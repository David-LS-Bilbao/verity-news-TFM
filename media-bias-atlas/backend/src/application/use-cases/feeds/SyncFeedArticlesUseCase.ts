import { collectFeedItems } from './collect-feed-items';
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

    if (!feed.isActive) throw new Error('Feed is paused');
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
      
      const { articles, fetched } = collectFeedItems(feedId, parsedFeed);
      result.fetched = fetched;
      if (articles.length) {
        result.inserted = (await this.articleRepository.saveManySkipDuplicates(articles)).count;
      }
      result.skipped = fetched - result.inserted;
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
