-- Manual, explicit-target audit only. Never auto-loads DATABASE_URL or credentials.
-- Run after the operator has verified the database/environment; results are aggregate only.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '10s';
SELECT current_database() AS database_name;
SELECT extversion AS pgvector_version FROM pg_extension WHERE extname = 'vector';
SELECT COUNT(*) AS articles,
       COUNT(*) FILTER (WHERE embedding IS NOT NULL) AS legacy_embeddings_unverified_provenance,
       COUNT(*) FILTER (WHERE embedding IS NULL) AS missing_embeddings,
       COUNT(*) FILTER (WHERE content IS NULL OR content !~ '[^[:space:]]') AS empty_content,
       COUNT(*) FILTER (WHERE embedding IS NOT NULL AND "updatedAt" > "analyzedAt") AS updated_after_analysis_heuristic
FROM articles;
SELECT vector_dims(embedding) AS dimensions, COUNT(*) AS vectors
FROM articles WHERE embedding IS NOT NULL GROUP BY vector_dims(embedding) ORDER BY dimensions;
-- Timestamp comparison is a heuristic, not a content hash or evidence of vector freshness.
COMMIT;
