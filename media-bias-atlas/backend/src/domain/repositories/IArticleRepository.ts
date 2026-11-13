import { Article, ClassificationStatus } from '../entities/Article';
import { OutletBiasStats } from '../entities/OutletBiasProfile';

export type PendingArticleWork = 'classification' | 'bias';

export interface IArticleRepository {
  saveManySkipDuplicates(articles: Omit<Article, 'id' | 'createdAt' | 'updatedAt' | 'isPolitical' | 'classificationStatus' | 'classificationReason' | 'classifiedAt'>[]): Promise<{ count: number }>;
  findByFeedId(feedId: string, limit?: number, isPolitical?: boolean, pendingWork?: PendingArticleWork): Promise<Article[]>;
  updateClassification(articleId: string, data: { isPolitical: boolean | null, classificationStatus: ClassificationStatus, classificationReason: string | null, classifiedAt: Date | null }): Promise<Article>;
  findById(articleId: string): Promise<Article | null>;
  getOutletBiasStats(outletId: string): Promise<OutletBiasStats>;
}
