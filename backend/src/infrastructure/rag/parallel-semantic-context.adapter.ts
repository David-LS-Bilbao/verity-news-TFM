import type { ParallelEmbeddingIndexPort } from '../../domain/services/parallel-embedding-index.interface';
import type { ISemanticContextStore } from '../../domain/services/semantic-retrieval.interface';
export class ParallelSemanticContextAdapter implements ISemanticContextStore {
 constructor(private readonly index: ParallelEmbeddingIndexPort) {}
 async ready(articleId?: string) {
  if (!articleId) return this.index.hasReady();
  const page = await this.index.planBatch({limit:1,scope:{articleId}});
  const item = page.items[0];
  return Boolean(item && item.articleId === articleId && item.status === 'READY' && item.chunks.length && await this.index.isCurrent(articleId,item.sourceHash));
 }
 current(articleId: string, sourceHash: string) { return this.index.isCurrent(articleId, sourceHash); }
 async retrieve(vector: number[], options: { limit: number; articleId?: string; uniqueArticles?: boolean }) {
  const hits = await this.index.query(vector, options);
  return hits.map(({id,articleId,text,sourceHash,score}) => ({id,articleId,text,sourceHash,score}));
 }
}
