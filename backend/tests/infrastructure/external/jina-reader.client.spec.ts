/**
 * JinaReaderClient Unit Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { JinaReaderClient } from '../../../src/infrastructure/external/jina-reader.client';
import { ExternalAPIError, ConfigurationError } from '../../../src/domain/errors/infrastructure.error';

// ============================================================================
// HELPERS
// ============================================================================

function makeResponse(ok: boolean, status: number, jsonData?: any) {
  return {
    ok,
    status,
    json: async () => jsonData,
  } as any;
}

// ============================================================================
// TESTS
// ============================================================================

describe('JinaReaderClient', () => {
  const originalFetch = global.fetch;
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NODE_ENV = 'test';
  });

  afterEach(() => {
    global.fetch = originalFetch;
    process.env.NODE_ENV = originalNodeEnv;
    vi.restoreAllMocks();
  });

  it.each(['https://www.theguardian.com/world/example', 'https://theguardian.com/world/example'])(
    'selects only the verified article container for Guardian: %s', async url => {
      const client = new JinaReaderClient('key');
      global.fetch = vi.fn().mockResolvedValue(makeResponse(true, 200, { data: { content: 'Article body', isSubscriberContent: false } }));
      const result = await client.scrapeUrl(url);
      expect(result.content).toBe('Article body');
      expect(global.fetch).toHaveBeenCalledWith('https://r.jina.ai/' + encodeURIComponent(url), expect.objectContaining({
        method: 'GET', headers: expect.objectContaining({
          'X-Target-Selector': '.article-body-commercial-selector', 'X-Remove-Selector': 'nav,footer,aside,header,.ad-slot',
          'X-Retain-Links': 'text', 'X-Retain-Images': 'none', 'X-Retain-Media': 'none',
        }),
      }));
    },
  );

  it.each(['https://example.com/a', 'https://theguardian.com.evil.example/a', 'https://www.theguardian.com@evil.example/a'])(
    'keeps other publishers and lookalike hosts on their existing extraction profile: %s', async url => {
      const client = new JinaReaderClient('key');
      global.fetch = vi.fn().mockResolvedValue(makeResponse(true, 200, { content: 'Other content' }));
      await client.scrapeUrl(url);
      const headers = new Headers(vi.mocked(global.fetch).mock.calls[0][1]?.headers);
      expect(headers.has('X-Target-Selector')).toBe(false);
      expect(headers.has('X-Remove-Selector')).toBe(false);
    },
  );

  it('does not silently retry full-page extraction when the Guardian body selector returns empty', async () => {
    const client = new JinaReaderClient('key');
    global.fetch = vi.fn().mockResolvedValue(makeResponse(true, 200, { data: { content: '' } }));
    await expect(client.scrapeUrl('https://www.theguardian.com/world/example')).rejects.toMatchObject({
      statusCode: 422,
    });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('preserves subscriber metadata on a partial scoped body so the access policy can reject it', async () => {
    const client = new JinaReaderClient('key');
    global.fetch = vi.fn().mockResolvedValue(makeResponse(true, 200, { data: { content: 'Contenido parcial', isSubscriberContent: true } }));
    const result = await client.scrapeUrl('https://www.theguardian.com/world/example');
    expect(result.content).toBe('Contenido parcial');
    expect(result.metadataFlags?.isSubscriberContent).toBe(true);
  });

  it('preserves a publisher declaration that the article is not freely accessible', async () => {
    const client = new JinaReaderClient('key');
    global.fetch = vi.fn().mockResolvedValue(makeResponse(true, 200, { data: { content: 'Extracto', isAccessibleForFree: false } }));
    const result = await client.scrapeUrl('https://www.theguardian.com/world/example');
    expect(result.metadataFlags?.isAccessibleForFree).toBe(false);
  });

  it('availability remains a HEAD check with no article extraction selector', async () => {
    const client = new JinaReaderClient('key');
    global.fetch = vi.fn().mockResolvedValue(makeResponse(true, 200));
    expect(await client.isAvailable()).toBe(true);
    const [url, options] = vi.mocked(global.fetch).mock.calls[0];
    expect(url).toBe('https://r.jina.ai/' + encodeURIComponent('https://example.com'));
    expect(options?.method).toBe('HEAD');
    expect(new Headers(options?.headers).has('X-Target-Selector')).toBe(false);
  });

  it('no lanza error en desarrollo/test si apiKey vacia', () => {
    expect(() => new JinaReaderClient('')).not.toThrow();
  });

  it('lanza ConfigurationError si apiKey vacia en produccion', () => {
    process.env.NODE_ENV = 'production';
    expect(() => new JinaReaderClient('')).toThrow(ConfigurationError);
  });

  it('lanza ExternalAPIError si URL invalida', async () => {
    const client = new JinaReaderClient('key');

    await expect(client.scrapeUrl('invalid-url')).rejects.toBeInstanceOf(ExternalAPIError);
  });

  it('maneja status 401/429/404', async () => {
    const client = new JinaReaderClient('key');
    global.fetch = vi.fn().mockResolvedValueOnce(makeResponse(false, 401)) as any;

    await expect(client.scrapeUrl('https://example.com')).rejects.toMatchObject({
      message: expect.stringContaining('Invalid API key'),
    });

    (global.fetch as any).mockResolvedValueOnce(makeResponse(false, 429));
    await expect(client.scrapeUrl('https://example.com')).rejects.toMatchObject({
      message: expect.stringContaining('Rate limit'),
    });

    (global.fetch as any).mockResolvedValueOnce(makeResponse(false, 404));
    await expect(client.scrapeUrl('https://example.com')).rejects.toMatchObject({
      message: expect.stringContaining('URL not found'),
    });
  });

  it('parsea respuesta string (markdown)', async () => {
    const client = new JinaReaderClient('key');
    global.fetch = vi.fn().mockResolvedValueOnce(
      makeResponse(true, 200, '# Title\nContent')
    ) as any;

    const result = await client.scrapeUrl('https://example.com');

    expect(result.title).toBe('Title');
    expect(result.content).toContain('Content');
  });

  it('parsea respuesta estructurada y extrae imagen', async () => {
    const client = new JinaReaderClient('key');
    global.fetch = vi.fn().mockResolvedValueOnce(
      makeResponse(true, 200, {
        title: 'Structured Title',
        content: 'Structured content',
        ogImage: 'https://example.com/og.jpg',
      })
    ) as any;

    const result = await client.scrapeUrl('https://example.com');

    expect(result.title).toBe('Structured Title');
    expect(result.content).toContain('Structured content');
    expect(result.imageUrl).toBe('https://example.com/og.jpg');
  });

  it('parsea respuesta Jina con payload anidado en data.content', async () => {
    const client = new JinaReaderClient('key');
    global.fetch = vi.fn().mockResolvedValueOnce(
      makeResponse(true, 200, {
        code: 200,
        data: {
          title: 'Nested Title',
          content: 'Nested content body from jina.',
          description: 'Nested description',
          publishedDate: '2026-02-17',
        },
      })
    ) as any;

    const result = await client.scrapeUrl('https://example.com');

    expect(result.title).toBe('Nested Title');
    expect(result.content).toContain('Nested content body');
    expect(result.description).toBe('Nested description');
    expect(result.publishedDate).toBe('2026-02-17');
  });

  it('extrae flags de suscriptor desde payload/flags', async () => {
    const client = new JinaReaderClient('key');
    global.fetch = vi.fn().mockResolvedValueOnce(
      makeResponse(true, 200, {
        data: {
          title: 'Paywall sample',
          content: 'Contenido parcial',
          isSubscriberContent: true,
        },
        flags: {
          isSuscriberContent: true,
        },
      })
    ) as any;

    const result = await client.scrapeUrl('https://example.com');

    expect(result.metadataFlags).toEqual(
      expect.objectContaining({
        isSubscriberContent: true,
        isSuscriberContent: true,
      })
    );
  });

  it('lanza error si contenido vacio', async () => {
    const client = new JinaReaderClient('key');
    global.fetch = vi.fn().mockResolvedValueOnce(
      makeResponse(true, 200, { content: '' })
    ) as any;

    await expect(client.scrapeUrl('https://example.com')).rejects.toBeInstanceOf(ExternalAPIError);
  });

  it('isAvailable retorna false si fetch falla', async () => {
    const client = new JinaReaderClient('key');
    global.fetch = vi.fn().mockRejectedValueOnce(new Error('down')) as any;

    const ok = await client.isAvailable();

    expect(ok).toBe(false);
  });

  it('omite Authorization header cuando no hay apiKey', async () => {
    const client = new JinaReaderClient('');
    global.fetch = vi.fn().mockResolvedValueOnce(
      makeResponse(true, 200, '# Titulo\nContenido')
    ) as any;

    await client.scrapeUrl('https://example.com');

    expect(global.fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        headers: expect.not.objectContaining({ Authorization: expect.any(String) }),
      })
    );
  });
});
