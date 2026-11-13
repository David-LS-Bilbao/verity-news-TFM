import type { IGeminiClient } from '../../domain/services/gemini-client.interface';
import { AiDisabledError } from '../../domain/errors/infrastructure.error';
/** Editorial analysis never writes legacy vectors or pays again to repair an index. */
export class DeferredArticleEmbeddingClient implements IGeminiClient {
 constructor(private readonly client: IGeminiClient) {}
 analyzeArticle(...args: Parameters<IGeminiClient['analyzeArticle']>) { return this.client.analyzeArticle(...args); }
 chatWithContext(...args: Parameters<IGeminiClient['chatWithContext']>) { return this.client.chatWithContext(...args); }
 generateChatResponse(...args: Parameters<IGeminiClient['generateChatResponse']>) { return this.client.generateChatResponse(...args); }
 generateGeneralResponse(...args: Parameters<IGeminiClient['generateGeneralResponse']>) { return this.client.generateGeneralResponse(...args); }
 discoverRssUrl(...args: Parameters<IGeminiClient['discoverRssUrl']>) { return this.client.discoverRssUrl(...args); }
 isAvailable() { return this.client.isAvailable(); }
 async generateEmbedding(): Promise<never> { throw new AiDisabledError('ParallelIndexBackfill'); }
}
