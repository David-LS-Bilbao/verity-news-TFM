import { createHash } from 'node:crypto';
import { AiDisabledError, ExternalAPIError } from '../../domain/errors/infrastructure.error';
import { LowRelevanceError, ValidationError } from '../../domain/errors/domain.error';
import type { AIObservabilityContext } from '../../domain/services/gemini-client.interface';
import type { IRagEmbeddingProvider, ISemanticContextStore, ISemanticRetrieval } from '../../domain/services/semantic-retrieval.interface';
import { AnswerFromEvidenceUseCase } from '../use-cases/answer-from-evidence.usecase';
const unavailable = () => new ExternalAPIError('RAG', 'Semantic retrieval unavailable', 503);
export class DisabledSemanticRetrieval implements ISemanticRetrieval {
  async searchIds(): Promise<never> { throw new AiDisabledError('RAG'); }
  async answerArticle(): Promise<never> { throw new AiDisabledError('RAG'); }
}
/** Retrieval and evidence decisions are separate. No general-knowledge fallback. */
export interface SemanticRequestScope { withContext<T>(context: AIObservabilityContext | undefined, work: () => Promise<T>): Promise<T> }
export class SemanticEvidenceService implements ISemanticRetrieval {
  constructor(private readonly store: ISemanticContextStore, private readonly embeddings: IRagEmbeddingProvider,
    private readonly answers: AnswerFromEvidenceUseCase, private readonly scope?: SemanticRequestScope) {}
  private async vector(query: string, context?: AIObservabilityContext, articleId?: string) {
    if (typeof query !== 'string' || query.trim().length < 2 || Buffer.byteLength(query.trim(), 'utf8') > 1000) throw new ValidationError('Invalid semantic query');
    if (!await this.store.ready(articleId)) throw unavailable(); // No query cost for an empty/unprepared index.
    return this.embeddings.embed('query', query.trim(), context);
  }
  async searchIds(query: string, limit: number, context?: AIObservabilityContext): Promise<string[]> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new ValidationError('Invalid semantic limit');
    const vector = await this.vector(query, context);
    const hits = await this.store.retrieve(vector, { limit, uniqueArticles: true });
    const ids: string[] = [];
    for (const hit of hits) if (!ids.includes(hit.articleId) && await this.store.current(hit.articleId, hit.sourceHash)) ids.push(hit.articleId);
    return ids.slice(0, limit);
  }
  answerArticle(input: { articleId: string; title: string; url: string; question: string; context?: AIObservabilityContext }): Promise<string> {
    const work = () => this.answerScoped(input);
    return this.scope ? this.scope.withContext(input.context, work) : work();
  }
  private async answerScoped(input: { articleId: string; title: string; url: string; question: string; context?: AIObservabilityContext }): Promise<string> {
    if (!input.articleId) throw new ValidationError('Article identity required');
    const vector = await this.vector(input.question, input.context, input.articleId);
    const hits = await this.store.retrieve(vector, { limit: 3, articleId: input.articleId });
    if (hits.length === 0 || hits.some(hit => hit.articleId !== input.articleId)) throw unavailable();
    const result = await this.answers.execute({ question: input.question, sources: hits.map(hit => ({
      id: hit.id, text: hit.text, sourceHash: createHash('sha256').update(hit.text, 'utf8').digest('hex'),
    })) });
    if (result.decision === 'unavailable') throw unavailable();
    if (result.decision === 'abstain') throw new LowRelevanceError('No supporting evidence for the requested fact');
    for (const hit of hits) if (!await this.store.current(hit.articleId, hit.sourceHash)) throw unavailable();
    let source = input.title;
    try { const url = new URL(input.url); if (['https:', 'http:'].includes(url.protocol)) source += ' (' + url.href + ')'; } catch { /* Textual attribution remains. */ }
    return result.answer + '\n\nFuente: ' + source;
  }
}
