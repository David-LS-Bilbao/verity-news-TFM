import { createHash, randomUUID } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { EmbeddingChunk, EmbeddingClaim, EmbeddingHit, EmbeddingPlanItem, EmbeddingScope, ParallelEmbeddingIndexPort } from '../../domain/services/parallel-embedding-index.interface';
export const SOURCE_PROFILE_ID = 'f9dd633d8d9636e9be2ba23c17daaa8ac3262e05134ec1ca904659ace5eefbe6';
export const DEFAULT_DESCRIPTOR = Object.freeze({ version: 'parallel-embedding-space/v1', provider: 'google', model: 'gemini-embedding-001', dimension: 768, normalization: 'L2', sourceProfileId: SOURCE_PROFILE_ID, documentRecipe: 'title-newline-body/v1', queryRecipe: 'core001-query/v1', chunkRecipe: 'paragraph-codepoint-utf8/title200-total1000-reject-over64/v1', sourceVersion: 'article-source/v1', titleMaxUtf8Bytes: 200, inputMaxUtf8Bytes: 1000, maxChunksPerArticle: 64, paragraphFlushMinCapacityFraction: 0.5, newlines: 'CRLF-to-LF', titleTruncation: 'unicode-codepoints-prefix', oversize: 'reject', evaluation: 'source-profile-only; multi-chunk-not-calibrated' });
export type SpaceDescriptor = Omit<typeof DEFAULT_DESCRIPTOR, 'queryRecipe'> & { queryRecipe: string };
export interface ArticleSnapshot { id: string; title: string; content: string | null; description: string | null; analysisBlocked: boolean; accessStatus: string; language: string; source: string; publishedAt: Date; topicId: string | null; }
type Sql = Pick<Prisma.TransactionClient, '$queryRawUnsafe' | '$executeRawUnsafe'>;
const hash = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
function canonical(value: unknown): string { if (value === null || typeof value !== 'object') return JSON.stringify(value); if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'; return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical((value as Record<string, unknown>)[key])).join(',') + '}'; }
export function descriptorId(descriptor: SpaceDescriptor): string {
 for (const key of Object.keys(DEFAULT_DESCRIPTOR) as Array<keyof SpaceDescriptor>) if (key !== 'queryRecipe' && descriptor[key] !== DEFAULT_DESCRIPTOR[key]) throw Error('Unsupported embedding descriptor');
 if (typeof descriptor.queryRecipe !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9:/._-]{0,199}$/.test(descriptor.queryRecipe) || Object.keys(descriptor).length !== Object.keys(DEFAULT_DESCRIPTOR).length) throw Error('Invalid query recipe');
 return hash(canonical(descriptor));
}
const bodyOf = (article: ArticleSnapshot) => article.content || article.description || '';
export function sourceHash(article: ArticleSnapshot): string {
 const fields = [article.title, bodyOf(article), article.analysisBlocked ? '1' : '0', article.accessStatus, article.language];
 return hash('article-source/v1' + fields.map(value => Buffer.byteLength(value, 'utf8') + ':' + value).join(''));
}
export function eligible(article: ArticleSnapshot): boolean { return !article.analysisBlocked && !['PAYWALLED', 'PAYWALL', 'RESTRICTED'].includes(article.accessStatus) && bodyOf(article).trim().length > 0; }
export function resolveInput(article: ArticleSnapshot): { sourceHash: string; chunks: EmbeddingChunk[]; unsupported?: true } {
 if ([article.title, bodyOf(article)].some(value => Buffer.from(value, 'utf8').toString('utf8') !== value)) throw Error('Invalid Unicode source');
 let title = ''; for (const point of article.title) { if (Buffer.byteLength(title + point, 'utf8') > 200) break; title += point; }
 const prefix = title + '\n', capacity = 1000 - Buffer.byteLength(prefix, 'utf8'), chunks: EmbeddingChunk[] = [];
 let pending = '', bytes = 0, processed = 0, oversized = false;
 const flush = () => { if (pending.trim()) { const text = prefix + pending; chunks.push({ index: chunks.length, text, inputHash: hash(text) }); } pending = ''; bytes = 0; };
 if (!eligible(article)) return { sourceHash: sourceHash(article), chunks };
 const body = bodyOf(article).replace(/\r\n/g, '\n');
 for (const point of body) {
  processed += point.length;
  const size = Buffer.byteLength(point, 'utf8');
  if (bytes + size > capacity) { flush(); if (chunks.length === 64) { oversized = true; break; } }
  pending += point; bytes += size;
  if (pending.endsWith('\n\n') && bytes >= capacity / 2) { flush(); if (chunks.length === 64) { oversized = processed < body.length; break; } }
 }
 if (chunks.length < 64) flush();
 return oversized ? { sourceHash: sourceHash(article), chunks: [], unsupported: true } : { sourceHash: sourceHash(article), chunks };
}
export function vectorLiteral(vector: number[]): string {
 if (!Array.isArray(vector) || vector.length !== 768 || vector.some(value => typeof value !== 'number' || !Number.isFinite(value) || !Number.isFinite(Math.fround(value)))) throw Error('Expected 768 finite float32 dimensions');
 const values = vector.map(Math.fround), norm = Math.hypot(...values);
 if (!Number.isFinite(norm) || Math.abs(norm - 1) > 0.00001) throw Error('Expected L2-normalized vector');
 return '[' + values.join(',') + ']';
}
const projection = 'a.id,a.title,a.content,a.description,a.analysis_blocked AS "analysisBlocked",a.access_status::text AS "accessStatus",a.language,a.source,a."publishedAt",a."topicId"';
const fresh = 'verity_rag_source_hash(a.title,a.content,a.description,a.analysis_blocked,a.access_status::text,a.language)';
const whitespace = [9,10,11,12,13,32,160,5760,8192,8193,8194,8195,8196,8197,8198,8199,8200,8201,8202,8232,8233,8239,8287,12288,65279].map(code => 'chr(' + code + ')').join('||');
const readable = `NOT a.analysis_blocked AND a.access_status::text NOT IN ('PAYWALL','PAYWALLED','RESTRICTED') AND length(btrim(coalesce(nullif(a.content,''),a.description,''),${whitespace}))>0`;
function bounds(value: number, maximum: number) { if (!Number.isInteger(value) || value < 1 || value > maximum) throw Error('Invalid bounded page size'); }
function filters(scope: EmbeddingScope, parameters: unknown[]): string {
 const conditions: string[] = []; const add = (sql: string, value: unknown) => { parameters.push(value); conditions.push(sql.replace('?', '$' + parameters.length)); };
 if (scope.articleId !== undefined) add('a.id=?', scope.articleId);
 if (scope.language !== undefined) add('a.language=?', scope.language);
 if (scope.topicId !== undefined) add('a."topicId"=?', scope.topicId);
 if (scope.minDate !== undefined) { if (!(scope.minDate instanceof Date) || !Number.isFinite(scope.minDate.getTime())) throw Error('Invalid minimum date'); add('a."publishedAt">=?', scope.minDate); }
 return conditions.length ? ' AND ' + conditions.join(' AND ') : '';
}
export class ParallelEmbeddingIndex implements ParallelEmbeddingIndexPort {
 readonly id: string; readonly descriptor: SpaceDescriptor;
 constructor(private readonly prisma: PrismaClient, descriptor: SpaceDescriptor = DEFAULT_DESCRIPTOR) { this.id = descriptorId(descriptor); this.descriptor = Object.freeze({ ...descriptor }); }
 static resolveInput = resolveInput;
 private async space(sql: Sql) { await sql.$executeRawUnsafe('INSERT INTO rag_embedding_spaces(id,descriptor) VALUES ($1,$2::jsonb) ON CONFLICT(id) DO NOTHING', this.id, canonical(this.descriptor)); const rows = await sql.$queryRawUnsafe<Array<{ descriptor: unknown }>>('SELECT descriptor FROM rag_embedding_spaces WHERE id=$1', this.id); if (!rows[0] || canonical(rows[0].descriptor) !== canonical(this.descriptor)) throw Error('Embedding namespace collision'); }
 async planBatch(options: { afterArticleId?: string; limit: number; scope?: EmbeddingScope }) {
  bounds(options.limit, 100); const values: unknown[] = [this.id]; let where = filters(options.scope || {}, values);
  if (options.afterArticleId !== undefined) { values.push(options.afterArticleId); where += ' AND a.id>$' + values.length; }
  values.push(options.limit + 1);
  const rows = await this.prisma.$queryRawUnsafe<Array<ArticleSnapshot & { status: string | null; jobHash: string | null }>>(`SELECT ${projection},j.state AS status,j.source_hash AS "jobHash" FROM articles a LEFT JOIN rag_embedding_jobs j ON j.article_id=a.id AND j.space_id=$1 WHERE ${readable}${where} ORDER BY a.id LIMIT $${values.length}`, ...values);
  const page = rows.slice(0, options.limit); return { items: page.map(row => { const resolved = resolveInput(row); return { articleId: row.id, ...resolved, status: resolved.unsupported ? 'UNSUPPORTED' : row.status === 'READY' && row.jobHash !== resolved.sourceHash ? 'STALE' : row.status || 'NEW' }; }), nextCursor: rows.length > options.limit ? page[page.length - 1].id : null };
 }
 async claim(item: EmbeddingPlanItem): Promise<EmbeddingClaim | null> {
  return this.prisma.$transaction(async sql => {
   await this.space(sql);
   const articles = await sql.$queryRawUnsafe<ArticleSnapshot[]>(`SELECT ${projection} FROM articles a WHERE a.id=$1 FOR UPDATE`, item.articleId);
   const article = articles[0]; if (!article || !eligible(article)) return null;
   const resolved = resolveInput(article); if (resolved.sourceHash !== item.sourceHash || !resolved.chunks.length) return null;
   const jobs = await sql.$queryRawUnsafe<Array<{ state: string; source_hash: string }>>('SELECT state,source_hash FROM rag_embedding_jobs WHERE space_id=$1 AND article_id=$2 FOR UPDATE', this.id, item.articleId);
   const previous = jobs[0];
   if (previous && (['IN_FLIGHT','UNCERTAIN'].includes(previous.state) || previous.source_hash === resolved.sourceHash)) return null;
   const claimId = randomUUID();
   await sql.$executeRawUnsafe(`INSERT INTO rag_embedding_jobs(space_id,article_id,source_hash,state,claim_id) VALUES ($1,$2,$3,'IN_FLIGHT',$4::uuid) ON CONFLICT(space_id,article_id) DO UPDATE SET source_hash=$3,state='IN_FLIGHT',claim_id=$4::uuid,claimed_at=now(),completed_at=NULL`, this.id, item.articleId, resolved.sourceHash, claimId);
   return { articleId: item.articleId, ...resolved, spaceId: this.id, claimId, status: 'IN_FLIGHT' };
  });
 }
 async complete(claim: EmbeddingClaim, vectors: number[][]): Promise<'READY' | 'STALE'> {
  if (claim.spaceId !== this.id || vectors.length !== claim.chunks.length) throw Error('Claim/vector mismatch');
  const literals = vectors.map(vectorLiteral); // Validate every vector before opening any SQL transaction.
  return this.prisma.$transaction(async sql => {
   const articles = await sql.$queryRawUnsafe<ArticleSnapshot[]>(`SELECT ${projection} FROM articles a WHERE a.id=$1 FOR UPDATE`, claim.articleId);
   const jobs = await sql.$queryRawUnsafe<Array<{ claim_id: string; source_hash: string; state: string }>>('SELECT claim_id,source_hash,state FROM rag_embedding_jobs WHERE space_id=$1 AND article_id=$2 FOR UPDATE', this.id, claim.articleId);
   const job = jobs[0]; if (!job || job.claim_id !== claim.claimId || job.source_hash !== claim.sourceHash || job.state !== 'IN_FLIGHT') throw Error('Claim is not active');
   const article = articles[0]; const resolved = article && resolveInput(article);
   if (!article || !eligible(article) || resolved!.sourceHash !== claim.sourceHash) { await sql.$executeRawUnsafe("UPDATE rag_embedding_jobs SET state='STALE',completed_at=now() WHERE space_id=$1 AND article_id=$2", this.id, claim.articleId); return 'STALE'; }
   if (resolved!.chunks.length !== vectors.length || resolved!.chunks.some((chunk,index) => chunk.inputHash !== claim.chunks[index]?.inputHash || chunk.text !== claim.chunks[index]?.text)) throw Error('Claim input snapshot mismatch');
   await sql.$executeRawUnsafe('DELETE FROM rag_embedding_chunks WHERE space_id=$1 AND article_id=$2', this.id, claim.articleId);
   for (const chunk of resolved!.chunks) await sql.$executeRawUnsafe('INSERT INTO rag_embedding_chunks(space_id,article_id,chunk_index,source_hash,input_hash,chunk_text,embedding) VALUES ($1,$2,$3,$4,$5,$6,$7::vector)', this.id, claim.articleId, chunk.index, claim.sourceHash, chunk.inputHash, chunk.text, literals[chunk.index]);
   await sql.$executeRawUnsafe("UPDATE rag_embedding_jobs SET state='READY',completed_at=now() WHERE space_id=$1 AND article_id=$2", this.id, claim.articleId); return 'READY';
  });
 }
 async markUncertain(claim: EmbeddingClaim): Promise<void> { if (claim.spaceId !== this.id) throw Error('Wrong namespace'); await this.prisma.$executeRawUnsafe("UPDATE rag_embedding_jobs SET state='UNCERTAIN' WHERE space_id=$1 AND article_id=$2 AND claim_id=$3::uuid AND state='IN_FLIGHT'", this.id, claim.articleId, claim.claimId); }
 async hasReady(): Promise<boolean> {
  const rows = await this.prisma.$queryRawUnsafe<Array<{ ready: boolean }>>(`SELECT EXISTS(SELECT 1 FROM rag_embedding_chunks c JOIN rag_embedding_jobs j USING(space_id,article_id) JOIN articles a ON a.id=c.article_id WHERE c.space_id=$1 AND j.state='READY' AND c.source_hash=j.source_hash AND c.source_hash=${fresh} AND ${readable}) AS ready`, this.id);
  return rows[0]?.ready === true;
 }
 async isCurrent(articleId: string, currentHash: string): Promise<boolean> {
  if (!/^[a-f0-9]{64}$/.test(currentHash)) throw Error('Invalid source hash');
  const rows = await this.prisma.$queryRawUnsafe<Array<{ current: boolean }>>(`SELECT EXISTS(SELECT 1 FROM articles a WHERE a.id=$1 AND ${readable} AND ${fresh}=$2) AS current`, articleId, currentHash);
  return rows[0]?.current === true;
 }
 async query(vector: number[], options: EmbeddingScope & { limit: number; uniqueArticles?: boolean }): Promise<EmbeddingHit[]> {
  const literal = vectorLiteral(vector); bounds(options.limit, 50); const values: unknown[] = [this.id, literal]; const where = filters(options, values); values.push(options.limit);
  const rows = await this.prisma.$queryRawUnsafe<Array<{ articleId: string; chunkIndex: number; text: string; sourceHash: string; inputHash: string; score: number; title: string; source: string; publishedAt: Date }>>(`WITH eligible_chunks AS MATERIALIZED (SELECT c.*,a.title,a.source,a."publishedAt" FROM rag_embedding_chunks c JOIN rag_embedding_jobs j USING(space_id,article_id) JOIN articles a ON a.id=c.article_id WHERE c.space_id=$1 AND j.state='READY' AND c.source_hash=j.source_hash AND c.source_hash=${fresh} AND ${readable}${where}), ranked AS (SELECT *,row_number() OVER (PARTITION BY article_id ORDER BY embedding <=> $2::vector,chunk_index) AS article_rank FROM eligible_chunks) SELECT article_id AS "articleId",chunk_index AS "chunkIndex",chunk_text AS text,source_hash AS "sourceHash",input_hash AS "inputHash",1-(embedding <=> $2::vector) AS score,title,source,"publishedAt" FROM ranked ${options.uniqueArticles ? 'WHERE article_rank=1' : ''} ORDER BY embedding <=> $2::vector,article_id,chunk_index LIMIT $${values.length}`, ...values);
  return rows.map(row => ({ id: this.id + ':' + row.articleId + ':' + row.chunkIndex, articleId: row.articleId, text: row.text, sourceHash: row.sourceHash, inputHash: row.inputHash, score: Number(row.score), metadata: { title: row.title, source: row.source, publishedAt: row.publishedAt } }));
 }
}
