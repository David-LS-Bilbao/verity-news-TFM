export interface EmbeddingChunk { index: number; text: string; inputHash: string; }
export interface EmbeddingPlanItem { articleId: string; sourceHash: string; chunks: EmbeddingChunk[]; status: string; }
export interface EmbeddingClaim extends EmbeddingPlanItem { spaceId: string; claimId: string; }
export interface EmbeddingScope { articleId?: string; language?: string; minDate?: Date; topicId?: string; }
export interface EmbeddingHit { id: string; articleId: string; text: string; sourceHash: string; inputHash: string; score: number; metadata: { title: string; source: string; publishedAt: Date }; }
export interface ParallelEmbeddingIndexPort {
 readonly id: string;
 planBatch(options: { afterArticleId?: string; limit: number; scope?: EmbeddingScope }): Promise<{ items: EmbeddingPlanItem[]; nextCursor: string | null }>;
 claim(item: EmbeddingPlanItem): Promise<EmbeddingClaim | null>;
 complete(claim: EmbeddingClaim, vectors: number[][]): Promise<'READY' | 'STALE'>;
 markUncertain(claim: EmbeddingClaim): Promise<void>;
 hasReady(): Promise<boolean>;
 isCurrent(articleId: string, sourceHash: string): Promise<boolean>;
 query(vector: number[], options: EmbeddingScope & { limit: number; uniqueArticles?: boolean }): Promise<EmbeddingHit[]>;
}
