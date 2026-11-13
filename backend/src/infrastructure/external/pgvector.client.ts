/**
 * PgVectorClient Implementation (Infrastructure Layer)
 * Vector database client using pgvector extension in PostgreSQL
 * Replaces ChromaDB for semantic search
 */

import { PrismaClient } from '@prisma/client';
import { ValidationError } from '../../domain/errors/domain.error';
import { IVectorClient, ArticleVectorMetadata, QueryResult } from '../../domain/services/vector-client.interface';
import {
  ExternalAPIError,
  ConfigurationError,
} from '../../domain/errors/infrastructure.error';

// This validates the existing legacy column only; equal dimensions do not identify a vector space.
const LEGACY_VECTOR_DIMENSIONS = 768;

function serializeVector(vector: number[]): string {
  if (!Array.isArray(vector) || vector.length !== LEGACY_VECTOR_DIMENSIONS) {
    throw new ValidationError(`Vector must contain exactly ${LEGACY_VECTOR_DIMENSIONS} components`);
  }
  let squaredNorm = 0;
  for (const value of vector) {
    if (!Number.isFinite(value)) {
      throw new ValidationError('Vector components must be finite numbers');
    }
    const storedValue = Math.fround(value);
    if (!Number.isFinite(storedValue) || (value !== 0 && storedValue === 0)) {
      throw new ValidationError('Vector components must be representable as float32');
    }
    squaredNorm += storedValue * storedValue;
  }
  // pgvector stores float32 values: reject zero and unsafe squared norms before SQL.
  const storedNorm = Math.fround(squaredNorm);
  if (!Number.isFinite(storedNorm) || storedNorm <= 0) {
    throw new ValidationError('Vector must have a finite nonzero float32 squared norm');
  }
  return `[${vector.join(',')}]`;
}

function validateLimit(limit: number): void {
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new ValidationError('Vector query limit must be an integer between 1 and 50');
  }
}

/**
 * PgVectorClient uses PostgreSQL's pgvector extension for vector similarity search
 * - Cosine distance operator: <=>
 * - Embeddings stored directly in Article table
 * - No separate vector store needed (consolidated in main DB)
 */
export class PgVectorClient implements IVectorClient {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  /**
   * Initialize pgvector extension (should be done via migration)
   * This method verifies the extension is enabled
   */
  async initCollection(): Promise<boolean> {
    try {
      // Verify pgvector extension is enabled
      const extensionCheck = await this.prisma.$queryRaw<Array<{ extname: string }>>`
        SELECT extname FROM pg_extension WHERE extname = 'vector';
      `;

      if (extensionCheck.length === 0) {
        throw new ConfigurationError(
          'pgvector extension not enabled. Run migration to enable it.'
        );
      }

      // Count articles with embeddings (using raw SQL since embedding is Unsupported type)
      const countResult = await this.prisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(*) as count FROM articles WHERE embedding IS NOT NULL
      `;
      const count = Number(countResult[0]?.count || 0);

      console.info(`[PgVectorClient] pgvector extension ready. Articles with embeddings: ${count}`);
      return true;
    } catch (error) {
      const err = error as Error;
      console.error(`[PgVectorClient] Error initializing: ${err.message}`);

      throw new ExternalAPIError(
        'PostgreSQL',
        `Failed to initialize pgvector: ${err.message}`,
        500,
        err
      );
    }
  }

  /**
   * Check if PostgreSQL is available
   */
  async healthCheck(): Promise<boolean> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return true;
    } catch (error) {
      const err = error as Error;
      console.error(`[PgVectorClient] Health check failed: ${err.message}`);
      return false;
    }
  }

  /**
   * Upsert an article's embedding into PostgreSQL
   * Updates existing article's embedding field
   */
  async upsertItem(
    id: string,
    embedding: number[],
    _metadata: ArticleVectorMetadata,
    _document: string
  ): Promise<void> {
    const vectorString = serializeVector(embedding);
    try {
      // Update article with embedding using raw SQL for pgvector compatibility
      const updatedRows = await this.prisma.$executeRaw`
        UPDATE articles
        SET embedding = ${vectorString}::vector
        WHERE id = ${id}
      `;
      if (updatedRows !== 1) {
        throw new Error('Embedding update did not affect exactly one article');
      }

      console.info(`[PgVectorClient] Embedding updated for article: ${id.substring(0, 8)}...`);
    } catch (error) {
      const err = error as Error;
      console.error(`[PgVectorClient] Error upserting embedding: ${err.message}`);

      throw new ExternalAPIError(
        'PostgreSQL',
        `Failed to upsert embedding: ${err.message}`,
        500,
        err
      );
    }
  }

  /**
   * Query similar documents using cosine distance
   * Returns article IDs ordered by similarity (smallest distance = most similar)
   */
  async querySimilar(queryVector: number[], limit: number = 10): Promise<string[]> {
    validateLimit(limit);
    const vectorString = serializeVector(queryVector);
    try {

      // Use cosine distance operator (<=>) for similarity search
      // Order by distance ASC (smallest distance = most similar)
      const results = await this.prisma.$queryRaw<Array<{
        id: string;
        title: string;
        source: string;
        category: string;
        publishedAt: Date;
        distance: number;
      }>>`
        SELECT
          id,
          title,
          source,
          category,
          "publishedAt",
          embedding <=> ${vectorString}::vector AS distance
        FROM articles
        WHERE embedding IS NOT NULL
        ORDER BY distance ASC, id ASC
        LIMIT ${limit}
      `;

      // Detailed logging for TFM technical report
      console.info(`\n📊 [VECTOR SEARCH RESULTS - querySimilar]`);
      console.info(`   topK solicitado: ${limit}`);
      console.info(`   Resultados encontrados: ${results.length}`);

      if (results.length > 0) {
        console.info(`\n   📄 Documentos detallados:`);
        results.forEach((result, index) => {
          const score = 1 - result.distance; // Cosine similarity score
          console.info(`\n   [Doc ${index + 1}]`);
          console.info(`     - docId: ${result.id}`);
          console.info(`     - score (similarity): ${score.toFixed(4)}`);
          console.info(`     - distance (cosine): ${result.distance.toFixed(4)}`);
          console.info(`     - source: ${result.source}`);
          console.info(`     - category: ${result.category}`);
          console.info(`     - publishedAt: ${result.publishedAt.toISOString()}`);
          console.info(`     - title: ${result.title.substring(0, 80)}...`);
        });
      }
      console.info(`\n`);

      const ids = results.map(r => r.id);
      return ids;
    } catch (error) {
      const err = error as Error;
      console.error(`[PgVectorClient] Error querying similar: ${err.message}`);

      throw new ExternalAPIError(
        'PostgreSQL',
        `Failed to query similar items: ${err.message}`,
        500,
        err
      );
    }
  }

  /**
   * Query similar documents and return full results with content
   * Used for RAG (Retrieval-Augmented Generation)
   */
  async querySimilarWithDocuments(queryVector: number[], limit: number = 5): Promise<QueryResult[]> {
    validateLimit(limit);
    const vectorString = serializeVector(queryVector);
    try {

      // Fetch articles with content, metadata, and distance
      const results = await this.prisma.$queryRaw<
        Array<{
          id: string;
          title: string;
          content: string;
          source: string;
          publishedAt: Date;
          biasScore: number | null;
          distance: number;
        }>
      >`
        SELECT
          id,
          title,
          content,
          source,
          "publishedAt",
          "biasScore",
          embedding <=> ${vectorString}::vector AS distance
        FROM articles
        WHERE embedding IS NOT NULL AND content IS NOT NULL
          AND content ~ '[^[:space:]]'
        ORDER BY distance ASC, id ASC
        LIMIT ${limit}
      `;

      const queryResults: QueryResult[] = results.map(row => ({
        id: row.id,
        document: row.content || '',
        metadata: {
          title: row.title,
          source: row.source,
          publishedAt: row.publishedAt.toISOString(),
          biasScore: row.biasScore ?? undefined,
        },
        distance: row.distance,
      }));

      console.info(`[PgVectorClient] RAG Query - Found ${queryResults.length} articles with content`);

      return queryResults;
    } catch (error) {
      const err = error as Error;
      console.error(`[PgVectorClient] Error querying with documents: ${err.message}`);

      throw new ExternalAPIError(
        'PostgreSQL',
        `Failed to query with documents: ${err.message}`,
        500,
        err
      );
    }
  }
}
