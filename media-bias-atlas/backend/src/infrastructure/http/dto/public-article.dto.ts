import { Article } from '../../../domain/entities/Article';
import { ArticleBiasAnalysis } from '../../../domain/entities/ArticleBiasAnalysis';

/** Public projections deliberately exclude stored provider payloads and operational diagnostics. */
export function toPublicBiasAnalysis(analysis: ArticleBiasAnalysis) {
 return {
  id: analysis.id, articleId: analysis.articleId, status: analysis.status,
  provider: analysis.provider, model: analysis.model, ideologyLabel: analysis.ideologyLabel,
  confidence: analysis.confidence, summary: analysis.summary, reasoningShort: analysis.reasoningShort,
  analyzedAt: analysis.analyzedAt, createdAt: analysis.createdAt, updatedAt: analysis.updatedAt,
 };
}
export function toPublicArticle(article: Article) {
 return {
  id: article.id, feedId: article.feedId, title: article.title, url: article.url,
  publishedAt: article.publishedAt, createdAt: article.createdAt, updatedAt: article.updatedAt,
  isPolitical: article.isPolitical, classificationStatus: article.classificationStatus,
  classificationReason: article.classificationReason, classifiedAt: article.classifiedAt,
  biasAnalysis: article.biasAnalysis ? toPublicBiasAnalysis(article.biasAnalysis) : null,
 };
}
