/**
 * PrismaNewsArticleRepository Unit Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Client } from 'pg';
import { PrismaNewsArticleRepository } from '../../../src/infrastructure/persistence/prisma-news-article.repository';
import { NewsArticle } from '../../../src/domain/entities/news-article.entity';
import { DatabaseError } from '../../../src/domain/errors/infrastructure.error';

// ============================================================================
// HELPERS
// ============================================================================

vi.mock('pg', async (importOriginal) => ({
  ...await importOriginal<typeof import('pg')>(),
  Client: vi.fn(),
}));

const baseDate = new Date('2026-01-01T00:00:00Z');

function mockLockConnection(acquired: boolean) {
  const connection = {
    connect: vi.fn().mockResolvedValue(undefined),
    query: vi.fn().mockImplementation(async (sql: string) =>
      sql.startsWith('SELECT') ? { rows: [{ acquired }] } : { rows: [] }
    ),
    on: vi.fn(),
    end: vi.fn().mockResolvedValue(undefined),
  };
  vi.mocked(Client).mockImplementation(function () {
    return connection as unknown as Client;
  });
  return connection;
}

function makePrismaArticle(overrides: Partial<any> = {}) {
  return {
    id: 'a1',
    title: 'Titulo',
    description: 'Desc',
    content: 'Contenido',
    url: 'https://example.com/a1',
    urlToImage: null,
    source: 'SourceA',
    author: null,
    publishedAt: baseDate,
    category: 'general',
    topicId: null,
    language: 'es',
    embedding: null,
    summary: null,
    biasScore: null,
    analysis: null,
    analyzedAt: null,
    internalReasoning: null,
    isFavorite: false,
    fetchedAt: baseDate,
    updatedAt: baseDate,
    ...overrides,
  };
}

function makeDomainArticle(overrides: Partial<any> = {}) {
  return NewsArticle.reconstitute({
    ...makePrismaArticle(),
    isFavorite: false,
    ...overrides,
  });
}

// ============================================================================
// TESTS
// ============================================================================

describe('PrismaNewsArticleRepository', () => {
  let prisma: any;
  let repository: PrismaNewsArticleRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = {
      article: {
        upsert: vi.fn(),
        findUnique: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
        update: vi.fn(),
      },
      favorite: {
        findUnique: vi.fn(),
        delete: vi.fn(),
        create: vi.fn(),
        upsert: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
      },
      $transaction: vi.fn(),
    };
    repository = new PrismaNewsArticleRepository(prisma as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('saveMany retorna si no hay articulos', async () => {
    await repository.saveMany([]);

    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.article.upsert).not.toHaveBeenCalled();
  });

  it('saveMany ejecuta upserts directos sin transaccion global', async () => {
    await repository.saveMany([
      makeDomainArticle({ id: 'a1', url: 'https://example.com/a1' }),
      makeDomainArticle({ id: 'a2', url: 'https://example.com/a2' }),
    ]);

    expect(prisma.article.upsert).toHaveBeenCalledTimes(2);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('una actualización del feed conserva el análisis, pero puede crearlo al insertar', async () => {
    const analysis = '{"summary":"Análisis anterior"}';
    await repository.saveMany([
      makeDomainArticle(),
      makeDomainArticle({ id: 'a2', url: 'https://example.com/a2', analysis, analyzedAt: baseDate }),
    ]);

    const [feed, analyzed] = prisma.article.upsert.mock.calls.map(([data]: any[]) => data);
    for (const key of ['analysis', 'summary', 'biasScore', 'analyzedAt', 'internalReasoning']) {
      expect(feed.update).not.toHaveProperty(key);
      expect(feed.create).toHaveProperty(key, null);
    }
    expect(analyzed.update).toHaveProperty('analysis', analysis);
    expect(analyzed.create).toHaveProperty('analysis', analysis);
  });

  it('un análisis activo impide que otro proceso ejecute el mismo trabajo', async () => {
    const connection = mockLockConnection(false);
    const work = vi.fn();

    await expect(repository.tryWithAnalysisLock('a1', work)).resolves.toEqual({ acquired: false });

    expect(work).not.toHaveBeenCalled();
    expect(connection.query).toHaveBeenNthCalledWith(1, 'BEGIN');
    expect(connection.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('pg_try_advisory_xact_lock'),
      ['verity:article-analysis:a1']
    );
    expect(connection.query).toHaveBeenNthCalledWith(3, 'ROLLBACK');
    expect(connection.end).toHaveBeenCalledOnce();
  });

  it('conserva el bloqueo hasta que acaba el trabajo y devuelve el resultado', async () => {
    const connection = mockLockConnection(true);
    const work = vi.fn(async () => {
      expect(connection.query).not.toHaveBeenCalledWith('ROLLBACK');
      expect(connection.end).not.toHaveBeenCalled();
      return 'resultado';
    });

    await expect(repository.tryWithAnalysisLock('a2', work)).resolves.toEqual({
      acquired: true,
      value: 'resultado',
    });
    expect(work).toHaveBeenCalledOnce();
    expect(connection.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('pg_try_advisory_xact_lock'),
      ['verity:article-analysis:a2']
    );
    expect(connection.query).toHaveBeenNthCalledWith(3, 'ROLLBACK');
    expect(connection.end).toHaveBeenCalledOnce();
  });

  it('cierra la conexión y conserva el error del trabajo si falla el rollback', async () => {
    const connection = mockLockConnection(true);
    connection.query.mockImplementation(async (sql: string) => {
      if (sql === 'ROLLBACK') throw new Error('Conexión interrumpida');
      return { rows: [{ acquired: true }] };
    });
    const failure = new Error('No se pudo analizar');

    await expect(repository.tryWithAnalysisLock('a1', async () => {
      throw failure;
    })).rejects.toBe(failure);
    expect(connection.query).toHaveBeenCalledWith('ROLLBACK');
    expect(connection.end).toHaveBeenCalledOnce();
  });

  it('findById retorna null si no existe', async () => {
    prisma.article.findUnique.mockResolvedValueOnce(null);

    const result = await repository.findById('a1');

    expect(result).toBeNull();
  });

  it('findById retorna entidad si existe', async () => {
    prisma.article.findUnique.mockResolvedValueOnce(makePrismaArticle({ id: 'a1' }));

    const result = await repository.findById('a1');

    expect(result?.id).toBe('a1');
  });

  it('findByUrl retorna null si no existe', async () => {
    prisma.article.findUnique.mockResolvedValueOnce(null);

    const result = await repository.findByUrl('https://example.com/a1');

    expect(result).toBeNull();
  });

  it('findByUrl retorna entidad si existe', async () => {
    prisma.article.findUnique.mockResolvedValueOnce(makePrismaArticle({ id: 'a1', url: 'https://example.com/a1' }));

    const result = await repository.findByUrl('https://example.com/a1');

    expect(result?.id).toBe('a1');
  });

  it('existsByUrl retorna true si count > 0', async () => {
    prisma.article.count.mockResolvedValueOnce(1);

    const result = await repository.existsByUrl('https://example.com/a1');

    expect(result).toBe(true);
  });

  it('existsByUrl retorna false si count = 0', async () => {
    prisma.article.count.mockResolvedValueOnce(0);

    const result = await repository.existsByUrl('https://example.com/a1');

    expect(result).toBe(false);
  });

  it('countFiltered usa favoritos por usuario cuando aplica', async () => {
    prisma.favorite.count.mockResolvedValueOnce(5);

    const result = await repository.countFiltered({ onlyFavorites: true, userId: 'u1' });

    expect(result).toBe(5);
    expect(prisma.article.count).not.toHaveBeenCalled();
  });

  it('countFiltered usa filtro de categoria cuando no hay favoritos', async () => {
    prisma.article.count.mockResolvedValueOnce(10);

    const result = await repository.countFiltered({ category: 'local', onlyFavorites: true });

    expect(result).toBe(10);
    expect(prisma.article.count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: expect.any(Array),
        }),
      })
    );
  });

  it('findAll delega a favoritos por usuario si aplica', async () => {
    const spy = vi
      .spyOn(repository as any, 'findFavoritesByUser')
      .mockResolvedValueOnce([makeDomainArticle({ id: 'fav1', isFavorite: true })]);

    const result = await repository.findAll({
      limit: 5,
      offset: 0,
      onlyFavorites: true,
      userId: 'u1',
    });

    expect(spy).toHaveBeenCalledWith('u1', 5, 0);
    expect(result[0].id).toBe('fav1');
  });

  it('findAll retorna [] si no hay resultados', async () => {
    prisma.article.findMany.mockResolvedValueOnce([]);

    const result = await repository.findAll({
      limit: 5,
      offset: 0,
      category: 'general',
    });

    expect(result).toEqual([]);
  });

  it('findAll interleavea y marca favoritos false sin usuario', async () => {
    prisma.article.findMany.mockResolvedValueOnce([
      makePrismaArticle({ id: 'a1', source: 'S1' }),
      makePrismaArticle({ id: 'a2', source: 'S1' }),
      makePrismaArticle({ id: 'a3', source: 'S2' }),
    ]);

    const result = await repository.findAll({
      limit: 2,
      offset: 0,
    });

    expect(result).toHaveLength(2);
    expect(result.every(article => article.isFavorite === false)).toBe(true);
  });

  it('findAll enriquece favoritos cuando hay usuario', async () => {
    prisma.article.findMany.mockResolvedValueOnce([
      makePrismaArticle({ id: 'a1', source: 'S1' }),
      makePrismaArticle({ id: 'a2', source: 'S2' }),
    ]);
    prisma.favorite.findMany.mockResolvedValueOnce([{ articleId: 'a2' }]);

    const result = await repository.findAll({
      limit: 2,
      offset: 0,
      userId: 'u1',
    });

    const fav = result.find(article => article.id === 'a2');
    const nonFav = result.find(article => article.id === 'a1');

    expect(fav?.isFavorite).toBe(true);
    expect(nonFav?.isFavorite).toBe(false);
  });

  it('findByIds retorna [] si ids vacios', async () => {
    const result = await repository.findByIds([]);

    expect(result).toEqual([]);
    expect(prisma.article.findMany).not.toHaveBeenCalled();
  });

  it('findByIds retorna entidades mapeadas', async () => {
    prisma.article.findMany.mockResolvedValueOnce([
      makePrismaArticle({ id: 'a1' }),
      makePrismaArticle({ id: 'a2', url: 'https://example.com/a2' }),
    ]);

    const result = await repository.findByIds(['a1', 'a2']);

    expect(result.map(a => a.id)).toEqual(['a1', 'a2']);
  });

  it('toggleFavorite retorna null si no existe', async () => {
    prisma.article.findUnique.mockResolvedValueOnce(null);

    const result = await repository.toggleFavorite('a1');

    expect(result).toBeNull();
    expect(prisma.article.update).not.toHaveBeenCalled();
  });

  it('toggleFavorite invierte isFavorite cuando existe', async () => {
    prisma.article.findUnique.mockResolvedValueOnce(makePrismaArticle({ id: 'a1', isFavorite: false }));
    prisma.article.update.mockResolvedValueOnce(makePrismaArticle({ id: 'a1', isFavorite: true }));

    const result = await repository.toggleFavorite('a1');

    expect(result?.isFavorite).toBe(true);
    expect(prisma.article.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ isFavorite: true, updatedAt: expect.any(Date) }),
      })
    );
  });

  it('toggleFavoriteForUser elimina favorito si ya existe', async () => {
    prisma.favorite.findUnique.mockResolvedValueOnce({ userId: 'u1', articleId: 'a1' });

    const result = await repository.toggleFavoriteForUser('u1', 'a1');

    expect(result).toBe(false);
    expect(prisma.favorite.delete).toHaveBeenCalled();
  });

  it('toggleFavoriteForUser crea favorito si no existe', async () => {
    prisma.favorite.findUnique.mockResolvedValueOnce(null);

    const result = await repository.toggleFavoriteForUser('u1', 'a1');

    expect(result).toBe(true);
    expect(prisma.favorite.create).toHaveBeenCalled();
  });

  it('addFavoriteForUser soporta desbloqueo', async () => {
    await repository.addFavoriteForUser('u1', 'a1', true);
    await repository.addFavoriteForUser('u1', 'a2', false);

    expect(prisma.favorite.upsert).toHaveBeenCalledTimes(2);
  });

  it('getUserFavoriteArticleIds retorna set vacio si no hay ids', async () => {
    const result = await repository.getUserFavoriteArticleIds('u1', []);

    expect(result.size).toBe(0);
    expect(prisma.favorite.findMany).not.toHaveBeenCalled();
  });

  it('getUserFavoriteArticleIds retorna set con ids', async () => {
    prisma.favorite.findMany.mockResolvedValueOnce([{ articleId: 'a1' }, { articleId: 'a2' }]);

    const result = await repository.getUserFavoriteArticleIds('u1', ['a1', 'a2']);

    expect(result.has('a1')).toBe(true);
    expect(result.has('a2')).toBe(true);
  });

  it('getUserUnlockedArticleIds retorna set vacio si no hay ids', async () => {
    const result = await repository.getUserUnlockedArticleIds('u1', []);

    expect(result.size).toBe(0);
    expect(prisma.favorite.findMany).not.toHaveBeenCalled();
  });

  it('getUserUnlockedArticleIds retorna set con ids', async () => {
    prisma.favorite.findMany.mockResolvedValueOnce([{ articleId: 'a1' }]);

    const result = await repository.getUserUnlockedArticleIds('u1', ['a1']);

    expect(result.has('a1')).toBe(true);
  });

  it('findFavoritesByUser marca isFavorite true', async () => {
    prisma.favorite.findMany.mockResolvedValueOnce([
      { article: makePrismaArticle({ id: 'a1', isFavorite: false }) },
    ]);

    const result = await repository.findFavoritesByUser('u1', 10, 0);

    expect(result[0].isFavorite).toBe(true);
  });

  it('getBiasDistribution usa biasScore null como neutral', async () => {
    prisma.article.findMany.mockResolvedValueOnce([
      { biasScore: null },
    ]);

    const result = await repository.getBiasDistribution();

    expect(result).toEqual({ left: 0, neutral: 1, right: 0 });
  });

  it('searchArticles retorna [] si query vacia', async () => {
    const result = await repository.searchArticles('   ', 10);

    expect(result).toEqual([]);
    expect(prisma.article.findMany).not.toHaveBeenCalled();
  });

  it('searchArticles retorna [] si no hay resultados', async () => {
    prisma.article.findMany.mockResolvedValueOnce([]);

    const result = await repository.searchArticles('andalucia lluvia', 5);

    expect(result).toEqual([]);
  });

  it('searchArticles retorna resultados sin usuario', async () => {
    prisma.article.findMany.mockResolvedValueOnce([
      makePrismaArticle({ id: 'a1', title: 'Andalucia' }),
    ]);

    const result = await repository.searchArticles('andalucia', 5);

    expect(result[0].isFavorite).toBe(false);
  });

  it('searchArticles enriquece favoritos cuando hay usuario', async () => {
    prisma.article.findMany.mockResolvedValueOnce([
      makePrismaArticle({ id: 'a1', title: 'Andalucia' }),
    ]);
    prisma.favorite.findMany.mockResolvedValueOnce([{ articleId: 'a1' }]);

    const result = await repository.searchArticles('andalucia', 5, 'u1');

    expect(result[0].isFavorite).toBe(true);
  });

  it('searchLocalArticles interleavea fuentes y respeta offset', async () => {
    prisma.article.findMany.mockResolvedValueOnce([
      makePrismaArticle({ id: 'a1', source: 'DEIA', category: 'local', url: 'https://example.com/a1' }),
      makePrismaArticle({ id: 'a2', source: 'DEIA', category: 'local', url: 'https://example.com/a2' }),
      makePrismaArticle({ id: 'a3', source: 'DEIA', category: 'local', url: 'https://example.com/a3' }),
      makePrismaArticle({ id: 'a4', source: 'DEIA', category: 'local', url: 'https://example.com/a4' }),
      makePrismaArticle({ id: 'b1', source: 'Google News', category: 'local', url: 'https://example.com/b1' }),
      makePrismaArticle({ id: 'b2', source: 'Google News', category: 'local', url: 'https://example.com/b2' }),
      makePrismaArticle({ id: 'b3', source: 'Google News', category: 'local', url: 'https://example.com/b3' }),
      makePrismaArticle({ id: 'b4', source: 'Google News', category: 'local', url: 'https://example.com/b4' }),
    ]);

    const result = await repository.searchLocalArticles({ city: 'Bilbao' }, 2, 1);

    expect(result.articles.map(article => article.id)).toEqual(['b1', 'a2']);
    expect(result.scopeUsed).toBe('city');
    expect(prisma.article.findMany).toHaveBeenCalledTimes(1);
  });

  it('searchLocalArticles usa fallback local cuando no hay coincidencias de ciudad', async () => {
    prisma.article.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        makePrismaArticle({ id: 'f1', source: 'DEIA', category: 'local', url: 'https://example.com/f1' }),
        makePrismaArticle({ id: 'f2', source: 'DEIA', category: 'local', url: 'https://example.com/f2' }),
        makePrismaArticle({ id: 'f3', source: '20 minutos', category: 'local', url: 'https://example.com/f3' }),
      ]);

    const result = await repository.searchLocalArticles({ city: 'Bilbao' }, 2, 0);

    expect(result.articles.map(article => article.id)).toEqual(['f1', 'f3']);
    expect(result.scopeUsed).toBe('general');
    expect(prisma.article.findMany).toHaveBeenCalledTimes(2);
  });

  it('searchLocalArticles no rompe si city llega undefined y hace fallback general', async () => {
    prisma.article.findMany.mockResolvedValueOnce([
      makePrismaArticle({ id: 'g1', source: 'DEIA', category: 'local', url: 'https://example.com/g1' }),
      makePrismaArticle({ id: 'g2', source: '20 minutos', category: 'local', url: 'https://example.com/g2' }),
    ]);

    const result = await repository.searchLocalArticles({ city: undefined as unknown as string }, 2, 0);

    expect(result.scopeUsed).toBe('general');
    expect(result.articles.map(article => article.id)).toEqual(['g1', 'g2']);
    expect(prisma.article.findMany).toHaveBeenCalledTimes(1);
  });

  it('save lanza DatabaseError si falla', async () => {
    prisma.article.upsert.mockRejectedValueOnce(new Error('DB error'));

    await expect(repository.save(makeDomainArticle())).rejects.toBeInstanceOf(DatabaseError);
  });
});
