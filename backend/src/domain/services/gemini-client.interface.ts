/**
 * IGeminiClient Interface (Domain Layer)
 * Contract for AI analysis service - NO implementation details
 */

import { ArticleAnalysis } from '../entities/news-article.entity';

export type AnalysisMode = 'low_cost' | 'moderate' | 'standard' | 'deep';

export interface AIObservabilityContext {
  requestId?: string;
  correlationId?: string;
  endpoint?: string;
  userId?: string;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  operationKey?: string;
  promptKey?: string;
  promptVersion?: string;
  promptTemplate?: string;
  promptSourceFile?: string;
}

export interface AnalyzeContentInput {
  title: string;
  content: string;
  source: string;
  language: string;
  analysisMode?: AnalysisMode;
  inputQuality?: 'full' | 'snippet_rss' | 'paywall_o_vacio' | 'unknown';
  textSource?: string;
  contentChars?: number;
  observability?: AIObservabilityContext;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatWithContextInput {
  systemContext: string;
  messages: ChatMessage[];
  observability?: AIObservabilityContext;
}

export interface ChatResponse {
  message: string;
}

export interface IGeminiClient {
  /**
   * Analyze article content for summary, bias, and sentiment
   * @throws ExternalAPIError if API call fails
   */
  analyzeArticle(input: AnalyzeContentInput): Promise<ArticleAnalysis>;

  /**
   * Chat with context injection (for article Q&A)
   * @throws ExternalAPIError if API call fails
   */
  chatWithContext(input: ChatWithContextInput): Promise<ChatResponse>;

  /**
   * Generate a chat response using RAG context (Retrieval-Augmented Generation)
   * Uses a focused system prompt that only answers from provided context
   * @param context The retrieved context from pgvector
   * @param question The user's question
   * @returns The AI-generated response
   * @throws ExternalAPIError if API call fails
   */
  generateChatResponse(
    context: string,
    question: string,
    observability?: AIObservabilityContext
  ): Promise<string>;

  /**
   * Generate a general chat response with full conversation history and Google Search
   * Uses Google Search Grounding for real-time data access
   * @param systemPrompt The system instructions for the LLM
   * @param messages Full conversation history (sliding window applied internally)
   * @returns The AI-generated response
   * @throws ExternalAPIError if API call fails
   */
  generateGeneralResponse(
    systemPrompt: string,
    messages: ChatMessage[],
    observability?: AIObservabilityContext
  ): Promise<string>;

  /**
   * Legacy embedding API retained for regression compatibility. Active routes use IRagEmbeddingProvider.
   * @param text The text to embed
   * @returns Array of numbers representing the embedding vector
   * @throws ExternalAPIError if API call fails
   */
  generateEmbedding(text: string, observability?: AIObservabilityContext): Promise<number[]>;

  /**
   * Check if the service is available
   */
  isAvailable(): Promise<boolean>;

  /**
   * Auto-discover RSS URL for a given media name
   * FEATURE: RSS AUTO-DISCOVERY (Sprint 9)
   * @param mediaName Name of the media outlet
   * @returns RSS URL if found, null otherwise
   */
  discoverRssUrl(mediaName: string, observability?: AIObservabilityContext): Promise<string | null>;
}
