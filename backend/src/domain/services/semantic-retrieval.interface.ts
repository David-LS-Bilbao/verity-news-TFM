import type { AIObservabilityContext } from './gemini-client.interface';
export interface SemanticHit {
  id: string; articleId: string; text: string; sourceHash: string; score: number;
}
export interface ISemanticContextStore {
  retrieve(vector: number[], options: { limit: number; articleId?: string; uniqueArticles?: boolean }): Promise<SemanticHit[]>;
  current(articleId: string, sourceHash: string): Promise<boolean>;
  ready(articleId?: string): Promise<boolean>;
}
export interface IRagEmbeddingProvider {
  /** Document text is already formatted as title + newline + chunk body. */
  embed(kind: 'document' | 'query', text: string, context?: AIObservabilityContext): Promise<number[]>;
}
export interface ISemanticRetrieval {
  searchIds(query: string, limit: number, context?: AIObservabilityContext): Promise<string[]>;
  answerArticle(input: { articleId: string; title: string; url: string; question: string; context?: AIObservabilityContext }): Promise<string>;
}
