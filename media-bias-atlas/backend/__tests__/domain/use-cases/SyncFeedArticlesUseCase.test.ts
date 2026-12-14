import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SyncFeedArticlesUseCase, SyncResult } from '../../../src/application/use-cases/feeds/SyncFeedArticlesUseCase';
import { IRssFeedRepository } from '../../../src/domain/repositories/IRssFeedRepository';
import { IArticleRepository } from '../../../src/domain/repositories/IArticleRepository';
const reader = { read: vi.fn() };

// Mocks formales


const mockFeedRepo: IRssFeedRepository = {
  save: vi.fn(),
  findAllByOutletId: vi.fn(),
  findById: vi.fn(),
  updateLastCheckedAt: vi.fn(),
};

const mockArticleRepo: IArticleRepository = {
  saveManySkipDuplicates: vi.fn(),
};

describe('SyncFeedArticlesUseCase', () => {
  let useCase: SyncFeedArticlesUseCase;

  beforeEach(() => {
    vi.clearAllMocks();
    useCase = new SyncFeedArticlesUseCase(mockFeedRepo, mockArticleRepo, reader);
  });

  it('una fuente en pausa no descarga, guarda ni actualiza la última consulta', async () => {
    vi.mocked(mockFeedRepo.findById).mockResolvedValueOnce({
      id: 'f1', isActive: false, url: 'https://medio.example/rss', outletId: 'm1',
      category: null, lastCheckedAt: null, createdAt: new Date(), updatedAt: new Date(),
    });
    await expect(useCase.execute('f1')).rejects.toThrow('Feed is paused');
    expect(reader.read).not.toHaveBeenCalled();
    expect(mockArticleRepo.saveManySkipDuplicates).not.toHaveBeenCalled();
    expect(mockFeedRepo.updateLastCheckedAt).not.toHaveBeenCalled();
  });

  it('1. Debe devolver status failed si el RSS Parser lanza error (XML roto / TimeOut)', async () => {
    // Configurar el feed que sí existe
    (mockFeedRepo.findById as any).mockResolvedValue({ id: 'f1', isActive: true, url: 'https://elpais.com/rss' });
    
    // Forzar caída de red en rss-parser simulando timeout o DNS error
    reader.read.mockRejectedValue(new Error('Network TimeOut'));

    const result = await useCase.execute('f1');
    
    expect(result.status).toBe('failed');
    expect(result.fetched).toBe(0);
    // Asegurarse de que el DB fue avisada del chequeo aunque haya fallado
    expect(mockFeedRepo.updateLastCheckedAt).toHaveBeenCalled();
  });

  it('2. Debe saltarse artículos sin título o links inválidos', async () => {
    (mockFeedRepo.findById as any).mockResolvedValue({ id: 'f1', isActive: true, url: 'https://fake-feed.com' });
    
    reader.read.mockResolvedValue({
      items: [
        { title: 'Noticia Válida', link: 'https://valida.com', pubDate: '2026-12-09T12:00:00Z' },
        { title: 'Sin Link', link: '', pubDate: '2026-12-09T12:00:00Z' },
        { title: 'Protocolo Loco', link: 'ftp://fake.com', pubDate: '2026-12-09T12:00:00Z' },
      ],
    });

    (mockArticleRepo.saveManySkipDuplicates as any).mockResolvedValue({ count: 1 });

    const result = await useCase.execute('f1');

    expect(result.status).toBe('success');
    expect(result.fetched).toBe(3);
    expect(result.inserted).toBe(1);
    expect(result.skipped).toBe(2); 
    
    // Se llamó la capa de persistencia con solo 1 artículo mapeado correctamente
    const passedArticles = (mockArticleRepo.saveManySkipDuplicates as any).mock.calls[0][0];
    expect(passedArticles).toHaveLength(1);
    expect(passedArticles[0].url).toBe('https://valida.com/');
  });

  it('no inventa fechas ni guarda enlaces no HTTP aunque empiecen por http', async () => {
    (mockFeedRepo.findById as any).mockResolvedValue({ id: 'f1', isActive: true, url: 'https://medio.example/rss' });
    reader.read.mockResolvedValue({ items: [
      { title: 'Válida', link: 'https://medio.example/1', isoDate: '2026-12-09T12:00:00Z' },
      { title: 'Sin fecha', link: 'https://medio.example/2' },
      { title: 'Fecha rota', link: 'https://medio.example/3', pubDate: 'ayer' },
      { title: 'URL rota', link: 'http-invalid', pubDate: '2026-12-09T12:00:00Z' },
      { title: '  ', link: 'https://medio.example/4', pubDate: '2026-12-09T12:00:00Z' },
    ] });
    (mockArticleRepo.saveManySkipDuplicates as any).mockResolvedValue({ count: 1 });
    const result = await useCase.execute('f1');
    expect(result).toMatchObject({ status: 'success', fetched: 5, inserted: 1, skipped: 4 });
    const articles = (mockArticleRepo.saveManySkipDuplicates as any).mock.calls[0][0];
    expect(articles).toHaveLength(1);
    expect(articles[0].publishedAt.toISOString()).toBe('2026-12-09T12:00:00.000Z');
  });

});
