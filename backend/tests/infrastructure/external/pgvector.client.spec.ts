import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PgVectorClient } from '../../../src/infrastructure/external/pgvector.client';
import { ExternalAPIError } from '../../../src/domain/errors/infrastructure.error';
import { ValidationError } from '../../../src/domain/errors/domain.error';

const vector = () => [1, ...Array(767).fill(0)];
const metadata = { title: 'Synthetic article', source: 'Local fixture', publishedAt: '2026-01-01T00:00:00.000Z' };
const invalidVectors: Array<[string, unknown]> = [
  ['empty', []], ['short', [1, 2]], ['long', Array(769).fill(1)], ['null', null],
  ['NaN', [NaN, ...Array(767).fill(0)]], ['infinity', [Infinity, ...Array(767).fill(0)]],
  ['negative infinity', [-Infinity, ...Array(767).fill(0)]], ['zero norm', Array(768).fill(0)],
  ['non-numeric value', ['1', ...Array(767).fill(0)]], ['sparse array', Array(768)],
  ['float32 component overflow', [1e100, ...Array(767).fill(0)]],
  ['float32 component underflow', [1e-100, ...Array(767).fill(0)]],
  ['float32 norm overflow', Array(768).fill(1e20)],
  ['float32 norm underflow', Array(768).fill(1e-30)],
];

describe('PgVectorClient legacy vector safety', () => {
  const prisma = { $executeRaw: vi.fn(), $queryRaw: vi.fn() };
  let client: PgVectorClient;
  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$executeRaw.mockResolvedValue(1);
    prisma.$queryRaw.mockResolvedValue([]);
    client = new PgVectorClient(prisma as any);
  });

  it.each(invalidVectors)('rejects %s before any query or write', async (_name, invalid) => {
    await expect(client.upsertItem('fixture-id', invalid as number[], metadata, 'fixture')).rejects.toBeInstanceOf(ValidationError);
    await expect(client.querySimilar(invalid as number[])).rejects.toBeInstanceOf(ValidationError);
    await expect(client.querySimilarWithDocuments(invalid as number[])).rejects.toBeInstanceOf(ValidationError);
    expect(prisma.$executeRaw).not.toHaveBeenCalled(); expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it.each([0, -1, 51, 1.5, Infinity, NaN])('rejects invalid limit %s before SQL', async (limit) => {
    await expect(client.querySimilar(vector(), limit)).rejects.toBeInstanceOf(ValidationError);
    await expect(client.querySimilarWithDocuments(vector(), limit)).rejects.toBeInstanceOf(ValidationError);
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('writes a finite nonzero vector through bound SQL values', async () => {
    const values = vector();
    await client.upsertItem('fixture-id', values, metadata, 'fixture');
    expect(prisma.$executeRaw).toHaveBeenCalledOnce();
    expect(prisma.$executeRaw.mock.calls[0].slice(1)).toEqual([`[${values.join(',')}]`, 'fixture-id']);
  });

  it.each([0, 2])('does not report a successful write when affected rows is %s', async (count) => {
    prisma.$executeRaw.mockResolvedValue(count);
    await expect(client.upsertItem('missing-id', vector(), metadata, '')).rejects.toThrow('exactly one article');
  });

  it('retains SQL failure as the cause', async () => {
    const cause = new Error('Synthetic database failure'); prisma.$executeRaw.mockRejectedValue(cause);
    const failure = await client.upsertItem('fixture-id', vector(), metadata, '').catch((error) => error);
    expect(failure).toBeInstanceOf(ExternalAPIError); expect(failure.cause).toBe(cause);
  });

  it('preserves returned similarity order when hydrating IDs', async () => {
    const rows = ['second', 'first'].map((id, index) => ({ id, title: 'Fixture', source: 'Local', category: null, publishedAt: new Date(metadata.publishedAt), distance: index / 2 }));
    prisma.$queryRaw.mockResolvedValue(rows);
    expect(await client.querySimilar(vector(), 2)).toEqual(['second', 'first']);
  });

  it('maps RAG content, distance and metadata without changing the vector', async () => {
    const values = vector();
    prisma.$queryRaw.mockResolvedValue([{ id: 'fixture-id', title: metadata.title, source: metadata.source,
      publishedAt: new Date(metadata.publishedAt), content: 'Real fixture content', biasScore: 0, distance: 0.25 }]);
    expect(await client.querySimilarWithDocuments(values)).toEqual([{ id: 'fixture-id', document: 'Real fixture content',
      distance: 0.25, metadata: { ...metadata, biasScore: 0 } }]);
    expect(values).toEqual(vector());
  });

  it.each(['querySimilar', 'querySimilarWithDocuments'] as const)('does not turn a %s database outage into empty success', async (method) => {
    prisma.$queryRaw.mockRejectedValue(new Error('Synthetic query failure'));
    await expect(client[method](vector())).rejects.toBeInstanceOf(ExternalAPIError);
  });
});
