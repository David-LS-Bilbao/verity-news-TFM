-- Parallel, empty namespace. No legacy embedding rewrite, seed, or backfill.
CREATE FUNCTION verity_rag_source_hash(t text,c text,d text,b boolean,a text,l text)
RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
 SELECT encode(sha256(convert_to('article-source/v1' ||
 octet_length(t)::text || ':' || t ||
 octet_length(coalesce(nullif(c,''),d,''))::text || ':' || coalesce(nullif(c,''),d,'') ||
 '1:' || CASE WHEN b THEN '1' ELSE '0' END ||
 octet_length(a)::text || ':' || a || octet_length(l)::text || ':' || l,'UTF8')),'hex')
$$;
CREATE TABLE rag_embedding_spaces (
 id text PRIMARY KEY CHECK(id ~ '^[a-f0-9]{64}$'), descriptor jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(jsonb_typeof(descriptor)='object' AND descriptor ?& ARRAY['version','provider','model','dimension','normalization','sourceProfileId','documentRecipe','queryRecipe','chunkRecipe','sourceVersion','evaluation','titleMaxUtf8Bytes','inputMaxUtf8Bytes','maxChunksPerArticle','paragraphFlushMinCapacityFraction','newlines','titleTruncation','oversize'] AND descriptor->>'model'='gemini-embedding-001' AND descriptor->>'dimension'='768' AND descriptor->>'normalization'='L2')
);
CREATE FUNCTION verity_rag_immutable_space() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN IF NEW.id<>OLD.id OR NEW.descriptor IS DISTINCT FROM OLD.descriptor THEN RAISE EXCEPTION 'Embedding spaces are immutable'; END IF; RETURN NEW; END $$;
CREATE TRIGGER rag_embedding_space_immutable BEFORE UPDATE ON rag_embedding_spaces FOR EACH ROW EXECUTE FUNCTION verity_rag_immutable_space();
CREATE TABLE rag_embedding_jobs (
 space_id text NOT NULL REFERENCES rag_embedding_spaces(id) ON DELETE RESTRICT ON UPDATE CASCADE, article_id text NOT NULL REFERENCES articles(id) ON DELETE CASCADE ON UPDATE CASCADE,
 source_hash text NOT NULL CHECK(source_hash ~ '^[a-f0-9]{64}$'),
 state text NOT NULL CHECK(state IN ('IN_FLIGHT','READY','STALE','UNCERTAIN')),
 claim_id uuid NOT NULL, claimed_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz,
 PRIMARY KEY(space_id,article_id)
);
CREATE TABLE rag_embedding_chunks (
 space_id text NOT NULL, article_id text NOT NULL, chunk_index integer NOT NULL CHECK(chunk_index BETWEEN 0 AND 63),
 source_hash text NOT NULL CHECK(source_hash ~ '^[a-f0-9]{64}$'), input_hash text NOT NULL CHECK(input_hash ~ '^[a-f0-9]{64}$'),
 chunk_text text NOT NULL CHECK(octet_length(chunk_text) BETWEEN 1 AND 1000), embedding vector(768) NOT NULL,
 CHECK(abs(vector_norm(embedding)-1)<0.00001),
 PRIMARY KEY(space_id,article_id,chunk_index),
 FOREIGN KEY(space_id,article_id) REFERENCES rag_embedding_jobs(space_id,article_id) ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX rag_embedding_jobs_state ON rag_embedding_jobs(space_id,state,article_id);

CREATE INDEX rag_embedding_jobs_article ON rag_embedding_jobs(article_id);
