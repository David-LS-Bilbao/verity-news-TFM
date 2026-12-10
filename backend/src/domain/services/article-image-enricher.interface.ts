import type { NewsAPIArticle } from './news-api-client.interface';

export interface IArticleImageEnricher {
  enrich(articles: NewsAPIArticle[]): Promise<NewsAPIArticle[]>;
}
