import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PgVectorClient } from '../../src/infrastructure/external/pgvector.client';
import { closePrismaClient, getPrismaClient } from '../../src/infrastructure/persistence/prisma.client';

// The integration config and setup validate the disposable database before this module loads.
const prisma = getPrismaClient();
const client = new PgVectorClient(prisma);
const basis = (a: number, b = 0) => [a, b, ...Array(766).fill(0)];
const fixtures = [
  { id: randomUUID(), values: basis(1), content: 'First aligned document' },
  { id: randomUUID(), values: basis(1), content: 'Second aligned document' },
  { id: randomUUID(), values: basis(1, 1), content: 'Diagonal document' },
  { id: randomUUID(), values: basis(0, 1), content: 'Orthogonal document' },
  { id: randomUUID(), values: basis(-1), content: 'Opposite document' },
  { id: randomUUID(), values: basis(1), content: '' },
  { id: randomUUID(), values: basis(1), content: ' \t\n\r\f\v' },
  { id: randomUUID(), values: basis(1), content: null },
];
const noVectorId = randomUUID();
const query = basis(1);
const cosineDistance = (left: number[], right: number[]) => {
  const dot = left.reduce((sum, value, index) => sum + value * right[index], 0);
  const norm = (values: number[]) => Math.sqrt(values.reduce((sum, value) => sum + value * value, 0));
  return 1 - dot / (norm(left) * norm(right));
};
const ordered = (documentsOnly = false) => fixtures.filter((row) => !documentsOnly || !!row.content?.trim())
  .map((row) => ({ ...row, distance: cosineDistance(row.values, query) }))
  .sort((left, right) => left.distance - right.distance || (left.id < right.id ? -1 : 1));

describe('PgVectorClient with disposable PostgreSQL and synthetic 768-dimensional vectors', () => {
  beforeAll(async () => {
    for (const row of fixtures) {
      await prisma.article.create({ data: {
        id: row.id, title: 'Synthetic vector fixture', url: `https://vectors.example/${row.id}`,
        source: 'Local vector fixture', publishedAt: new Date('2026-01-01'), content: row.content,
      } });
      await client.upsertItem(row.id, row.values, {
        title: 'Synthetic vector fixture', source: 'Local vector fixture', publishedAt: '2026-01-01T00:00:00.000Z',
      }, row.content ?? '');
    }
    await prisma.article.create({ data: { id: noVectorId, title: 'No embedding', url: `https://vectors.example/${noVectorId}`,
      source: 'Local vector fixture', publishedAt: new Date('2026-01-01'), content: 'Readable without an embedding' } });
  });
  afterAll(async () => {
    await prisma.article.deleteMany({ where: { id: { in: [...fixtures.map((row) => row.id), noVectorId] } } });
    await closePrismaClient();
  });

  it('matches independent cosine ordering, including deterministic ties', async () => {
    const actual = await client.querySimilar(query, 50);
    expect(actual).toEqual(ordered().map((row) => row.id));
    expect(actual).not.toContain(noVectorId);
  });

  it('returns the exact top K in stable order on repeated queries', async () => {
    const expected = ordered().slice(0, 2).map((row) => row.id);
    expect(await client.querySimilar(query, 2)).toEqual(expected);
    expect(await client.querySimilar(query, 2)).toEqual(expected);
  });

  it('returns real RAG documents with cosine distances and excludes null, empty and whitespace content', async () => {
    const actual = await client.querySimilarWithDocuments(query, 50);
    const expected = ordered(true);
    expect(actual.map((row) => row.id)).toEqual(expected.map((row) => row.id));
    for (let index = 0; index < expected.length; index += 1) {
      expect(actual[index].document).toBe(expected[index].content);
      expect(actual[index].distance).toBeCloseTo(expected[index].distance, 6);
      expect(actual[index].metadata.source).toBe('Local vector fixture');
    }
  });

  it('rejects missing article writes without claiming an indexed vector', async () => {
    const missingId = randomUUID();
    await expect(client.upsertItem(missingId, query, { title: 'Missing', source: 'Fixture', publishedAt: '2026-01-01' }, '')).rejects.toThrow('exactly one article');
    expect(await prisma.article.findUnique({ where: { id: missingId } })).toBeNull();
  });

  it('leaves a stored vector unchanged after rejecting an invalid replacement', async () => {
    const id = fixtures[0].id;
    const before = await prisma.$queryRaw<Array<{ vector: string }>>`SELECT embedding::text AS vector FROM articles WHERE id = ${id}`;
    await expect(client.upsertItem(id, Array(768).fill(0), { title: 'Fixture', source: 'Fixture', publishedAt: '2026-01-01' }, '')).rejects.toThrow();
    const after = await prisma.$queryRaw<Array<{ vector: string }>>`SELECT embedding::text AS vector FROM articles WHERE id = ${id}`;
    expect(after).toEqual(before);
  });
});
