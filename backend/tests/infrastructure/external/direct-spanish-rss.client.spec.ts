/**
 * DirectSpanishRssClient Unit Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DirectSpanishRssClient } from '../../../src/infrastructure/external/direct-spanish-rss.client';

describe('DirectSpanishRssClient', () => {
  let client: DirectSpanishRssClient;

  beforeEach(() => {
    client = new DirectSpanishRssClient();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resolveCategory maneja match directo, keywords y fallback', () => {
    const resolveCategory = (client as any).resolveCategory.bind(client);

    expect(resolveCategory()).toBe('general');
    expect(resolveCategory('deportes')).toBe('deportes');
    // Sprint 37: entretenimiento now has dedicated feeds (returns 'entretenimiento', not 'cultura')
    expect(resolveCategory('entretenimiento')).toBe('entretenimiento');
    expect(resolveCategory('entertainment')).toBe('entretenimiento');
    expect(resolveCategory('futbol y liga')).toBe('deportes');
    expect(resolveCategory('tema-desconocido')).toBe('general');
    // Sprint 37: new dedicated categories
    expect(resolveCategory('salud')).toBe('salud');
    expect(resolveCategory('medicina')).toBe('salud');
    expect(resolveCategory('espana')).toBe('espana');
    expect(resolveCategory('españa')).toBe('espana');
  });

  it('cleanDescription elimina HTML, decodifica entidades y trunca', () => {
    const cleanDescription = (client as any).cleanDescription.bind(client);

    const cleaned = cleanDescription('<p>Hola &quot;Mundo&quot; &amp; test</p>');
    expect(cleaned).toBe('Hola \"Mundo\" & test');

    const long = 'a'.repeat(305);
    const truncated = cleanDescription(long);
    expect(truncated?.length).toBe(300);
    expect(truncated).toMatch(/\.{3}$/);
  });

  it('transformRssItemToArticle extrae imagen de enclosure', () => {
    const transform = (client as any).transformRssItemToArticle.bind(client);
    const article = transform(
      {
        title: 'T1',
        description: '<b>Desc</b>',
        link: 'https://example.com',
        isoDate: '2026-02-01T00:00:00.000Z',
        enclosure: { url: 'https://img.com/1.jpg', type: 'image/jpeg' },
      },
      'Source',
      'source'
    );

    expect(article.urlToImage).toBe('https://img.com/1.jpg');
    expect(article.description).toBe('Desc');
  });

  it('transformRssItemToArticle usa mediaContent y mediaThumbnail como fallback', () => {
    const transform = (client as any).transformRssItemToArticle.bind(client);

    const articleMediaContent = transform(
      {
        title: 'T2',
        link: 'https://example.com/2',
        isoDate: '2026-02-01T00:00:00.000Z',
        mediaContent: [{ $: { url: 'https://img.com/2.jpg' } }],
      },
      'Source',
      'source'
    );

    const articleMediaThumb = transform(
      {
        title: 'T3',
        link: 'https://example.com/3',
        isoDate: '2026-02-01T00:00:00.000Z',
        mediaThumbnail: { $: { url: 'https://img.com/3.jpg' } },
      },
      'Source',
      'source'
    );

    expect(articleMediaContent.urlToImage).toBe('https://img.com/2.jpg');
    expect(articleMediaThumb.urlToImage).toBe('https://img.com/3.jpg');
  });

  it('extrae la miniatura anidada del vídeo de EL PAÍS como imagen editorial', () => {
    const article = (client as any).transformRssItemToArticle({
      title: 'Noticia nacional', link: 'https://elpais.com/espana/noticia.html',
      mediaContent: { $: { url: 'https://vdmedia.elpais.com/video.mp4', type: 'video/mp4' },
        'media:thumbnail': [{ $: { url: 'https://imagenes.elpais.com/foto.jpg?auth=public-signature' } }],
      },
    }, 'El País', 'elpais');
    expect(article.urlToImage).toBe('https://imagenes.elpais.com/foto.jpg?auth=public-signature');
  });

  it('usa feeds nacionales y descarta rutas internacionales sin filtrar palabras del titular', async () => {
    const base = { description: null, content: null, urlToImage: null, source: { id: 'europapress', name: 'Europa Press' }, author: null, publishedAt: '2026-12-09T12:00:00Z' };
    const spy = vi.spyOn(client as any, 'fetchSingleFeed').mockResolvedValue([
      { ...base, title: 'El Parlamento de Israel', url: 'https://www.europapress.es/internacional/noticia-israel.html' },
      { ...base, title: 'El Congreso español debate sobre Israel', url: 'https://www.europapress.es/nacional/noticia-congreso.html' },
    ]);
    const result = await client.fetchTopHeadlines({ category: 'espana', pageSize: 10 });
    expect(spy.mock.calls.some(([url]) => url.includes('ch=00069'))).toBe(false);
    expect(spy.mock.calls.some(([url]) => url.includes('ch=00066'))).toBe(true);
    expect(result.articles.every(article => new URL(article.url).pathname.startsWith('/nacional/'))).toBe(true);
    expect(result.articles[0].title).toContain('Israel');
  });

  it('extrae la imagen HTML del RSS y descarta píxeles, vídeos y URLs inseguras', () => {
    const transform = (client as any).transformRssItemToArticle.bind(client);
    const article = transform({
      title: 'Noticia con fotografía',
      link: 'https://medio.example/noticia',
      isoDate: '2026-12-09T12:00:00Z',
      mediaContent: { $: { url: 'http://medio.example/video.mp4' } },
      content: '<img width="1" height="1" src="https://tracker.example/pixel.gif">' +
        '<img src="javascript:alert(1)" data-src="/images/noticia.jpg">',
    }, 'Medio', 'medio');

    expect(article.urlToImage).toBe('https://medio.example/images/noticia.jpg');
    const unsafe = transform({
      title: 'Sin fotografía segura', link: 'https://medio.example/otra',
      content: '<img src="data:image/png;base64,abc">',
    }, 'Medio', 'medio');
    expect(unsafe.urlToImage).toBeNull();
    const video = transform({
      title: 'Vídeo en media:content', link: 'https://medio.example/video',
      mediaContent: { $: { url: 'https://www.youtube.com/watch?v=abc' } },
      content: '<img src="https://medio.example/fotograma.jpg">',
    }, 'Medio', 'medio');
    expect(video.urlToImage).toBe('https://medio.example/fotograma.jpg');
    const privateImage = transform({
      title: 'Imagen interna', link: 'https://medio.example/segura',
      content: '<img src="https://127.0.0.1/private.png">',
    }, 'Medio', 'medio');
    expect(privateImage.urlToImage).toBeNull();
  });

  it('lee la fotografía de content:encoded cuando el resumen RSS no tiene imagen', async () => {
    client = new DirectSpanishRssClient(async () => `
      <rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/">
        <channel><title>Medio</title><link>https://medio.example/</link><description>RSS</description>
          <item><title>Noticia con fotografía editorial</title><link>https://medio.example/noticia</link>
            <pubDate>Wed, 09 Dec 2026 12:00:00 GMT</pubDate>
            <description>Resumen sin fotografía.</description>
            <content:encoded><![CDATA[<p><img src="https://medio.example/foto.jpg" /></p>]]></content:encoded>
          </item>
        </channel>
      </rss>`);

    const articles = await (client as any).fetchSingleFeed('https://medio.example/feed/', 'Medio', 'medio');

    expect(articles).toHaveLength(1);
    expect(articles[0].urlToImage).toBe('https://medio.example/foto.jpg');
  });

  it('no atribuye Naukas o WebConsultas a AS ni Vanitatis a El Confidencial', async () => {
    const fetchSingleFeed = vi.spyOn(client as any, 'fetchSingleFeed').mockResolvedValue([]);
    await expect(client.fetchTopHeadlines({ category: 'ciencia' })).rejects.toThrow();
    await expect(client.fetchTopHeadlines({ category: 'salud' })).rejects.toThrow();
    await expect(client.fetchTopHeadlines({ category: 'entretenimiento' })).rejects.toThrow();
    await expect(client.fetchTopHeadlines({ category: 'tecnologia' })).rejects.toThrow();
    await expect(client.fetchTopHeadlines({ category: 'economia' })).rejects.toThrow();
    const calls = fetchSingleFeed.mock.calls;
    expect(calls.find(([url]) => url.includes('naukas.com'))?.slice(1)).toEqual(['Naukas', 'naukas']);
    expect(calls.find(([url]) => url.includes('webconsultas.com'))?.slice(1)).toEqual(['WebConsultas', 'webconsultas']);
    expect(calls.find(([url]) => url.includes('vanitatis.'))?.slice(1)).toEqual(['Vanitatis', 'vanitatis']);
    expect(calls.find(([url]) => url.includes('/xataka2'))?.slice(1)).toEqual(['Xataka', 'xataka']);
    expect(calls.find(([url]) => url.includes('/genbeta'))?.slice(1)).toEqual(['Genbeta', 'genbeta']);
    expect(calls.find(([url]) => url.includes('/applesfera'))?.slice(1)).toEqual(['Applesfera', 'applesfera']);
    expect(calls.find(([url]) => url.includes('/rss/invertia'))?.slice(1)).toEqual(['Invertia', 'invertia']);
  });

  it('descarta items sin título, URL HTTP original o fecha válida', async () => {
    client = new DirectSpanishRssClient(async () => 'fixture');
    vi.spyOn((client as any).parser, 'parseString').mockResolvedValue({ items: [
      { title: 'Válida', link: 'https://medio.example/1#seccion', isoDate: '2026-12-09T12:00:00Z' },
      { title: 'Sin fecha', link: 'https://medio.example/2' },
      { title: 'Sin enlace', isoDate: '2026-12-09T12:00:00Z' },
      { title: 'Relativa', link: '/noticia', isoDate: '2026-12-09T12:00:00Z' },
      { title: 'Archivo', link: 'file:///etc/passwd', isoDate: '2026-12-09T12:00:00Z' },
      { title: 'Fecha rota', link: 'https://medio.example/3', pubDate: 'ayer' },
      { title: '  ', link: 'https://medio.example/4', isoDate: '2026-12-09T12:00:00Z' },
    ] });
    const articles = await (client as any).fetchSingleFeed('https://medio.example/rss', 'Medio', 'medio');
    expect(articles).toHaveLength(1);
    expect(articles[0].url).toBe('https://medio.example/1');
    expect(articles[0].publishedAt).toBe('2026-12-09T12:00:00Z');
  });

  it('fetchTopHeadlines agrega y balancea articulos por fuente', async () => {
    const fetchSingleFeed = vi
      .spyOn(client as any, 'fetchSingleFeed')
      .mockImplementation(async () => [
        {
          title: 'A',
          description: null,
          content: null,
          url: 'https://a.com',
          urlToImage: null,
          source: { id: 's', name: 'S' },
          author: null,
          publishedAt: '2026-02-01T00:00:00.000Z',
        },
        {
          title: 'B',
          description: null,
          content: null,
          url: 'https://b.com',
          urlToImage: null,
          source: { id: 's', name: 'S' },
          author: null,
          publishedAt: '2026-02-02T00:00:00.000Z',
        },
      ]);

    const result = await client.fetchTopHeadlines({ category: 'general', pageSize: 5 });

    expect(fetchSingleFeed).toHaveBeenCalled();
    expect(result.status).toBe('ok');
    expect(result.articles.length).toBe(5);
    expect(result.totalResults).toBe(5);
  });

  it('fetchTopHeadlines lanza error si todas las fuentes fallan', async () => {
    vi.spyOn(client as any, 'fetchSingleFeed').mockRejectedValue(new Error('boom'));

    await expect(client.fetchTopHeadlines({ category: 'general' })).rejects.toThrow(
      'Direct RSS fetch failed'
    );
  });

  it('fetchTopHeadlines cubre multiples categorias', async () => {
    const fetchSingleFeed = vi
      .spyOn(client as any, 'fetchSingleFeed')
      .mockResolvedValue([
        {
          title: 'A',
          description: null,
          content: null,
          url: 'https://a.com',
          urlToImage: null,
          source: { id: 's', name: 'S' },
          author: null,
          publishedAt: '2026-02-01T00:00:00.000Z',
        },
      ]);

    await client.fetchTopHeadlines({ category: 'economia', pageSize: 3 });
    await client.fetchTopHeadlines({ category: 'tecnologia', pageSize: 3 });
    await client.fetchTopHeadlines({ category: 'ciencia', pageSize: 3 });
    await client.fetchTopHeadlines({ category: 'politica', pageSize: 3 });
    await client.fetchTopHeadlines({ category: 'internacional', pageSize: 3 });
    await client.fetchTopHeadlines({ category: 'cultura', pageSize: 3 });
    // Sprint 37: new dedicated categories
    await client.fetchTopHeadlines({ category: 'salud', pageSize: 3 });
    await client.fetchTopHeadlines({ category: 'espana', pageSize: 3 });
    await client.fetchTopHeadlines({ category: 'entretenimiento', pageSize: 3 });

    expect(fetchSingleFeed).toHaveBeenCalled();
  });
});
