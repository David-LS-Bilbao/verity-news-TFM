import type { ParallelEmbeddingIndexPort } from '../../domain/services/parallel-embedding-index.interface';
import type { IRagEmbeddingProvider } from '../../domain/services/semantic-retrieval.interface';
import { ValidationError } from '../../domain/errors/domain.error';
/** Durable claims are the checkpoint. A lost cursor never repeats READY/uncertain work. */
export class ParallelEmbeddingBackfillService {
 constructor(private readonly index: ParallelEmbeddingIndexPort, private readonly provider: IRagEmbeddingProvider) {}
 preview(options: { limit: number; afterArticleId?: string }) { return this.index.planBatch(options); }
 async run(options: { limit: number; afterArticleId?: string; maxCalls: number }) {
  if (!Number.isInteger(options.maxCalls) || options.maxCalls < 1 || options.maxCalls > 128) throw new ValidationError('Invalid backfill call limit');
  const maxCalls = options.maxCalls;
  const page = await this.index.planBatch({limit:options.limit,afterArticleId:options.afterArticleId});
  let calls = 0, completed = 0, stale = 0, skipped = 0, cursor = options.afterArticleId ?? null;
  for (const item of page.items) {
   if (!['NEW', 'STALE'].includes(item.status)) { skipped++; cursor = item.articleId; continue; }
   if (calls + item.chunks.length > maxCalls) return { calls, completed, stale, skipped, nextCursor: cursor, paused: true };
   const claim = await this.index.claim(item);
   if (!claim) { skipped++; cursor = item.articleId; continue; }
   try {
    if (claim.chunks.length > maxCalls - calls) throw new ValidationError('Claim exceeds bounded plan');
    const vectors: number[][] = [];
    for (const chunk of claim.chunks) {
     if (++calls > maxCalls) throw new ValidationError('Backfill exceeded reviewed call limit');
     vectors.push(await this.provider.embed('document', chunk.text));
    }
    const state = await this.index.complete(claim, vectors);
    if (state === 'READY') completed++; else stale++;
    cursor = item.articleId;
   } catch {
    // An uncertain provider/commit outcome must never be replayed automatically.
    await this.index.markUncertain(claim);
    throw new Error('Backfill stopped with uncertain outcome; review persistent claim');
   }
  }
  return { calls, completed, stale, skipped, nextCursor: page.nextCursor, paused: false };
 }
}
