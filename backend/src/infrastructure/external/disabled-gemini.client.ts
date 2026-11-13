import type { IGeminiClient } from '../../domain/services/gemini-client.interface';
import { AiDisabledError } from '../../domain/errors/infrastructure.error';

/** Explicit operating mode, not a fake response: paid capabilities are unavailable. */
export class DisabledGeminiClient implements IGeminiClient {
  private disabled(): never { throw new AiDisabledError(); }
  async isAvailable(): Promise<boolean> { return false; }
  async analyzeArticle(): Promise<never> { return this.disabled(); }
  async chatWithContext(): Promise<never> { return this.disabled(); }
  async generateChatResponse(): Promise<never> { return this.disabled(); }
  async generateGeneralResponse(): Promise<never> { return this.disabled(); }
  async generateEmbedding(): Promise<never> { return this.disabled(); }
  async discoverRssUrl(): Promise<never> { return this.disabled(); }
  async discoverLocalSources(): Promise<never> { return this.disabled(); }
}
