import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const network = vi.hoisted(() => ({ lookup: vi.fn(), httpRequest: vi.fn(), httpsRequest: vi.fn() }));
vi.mock('node:dns/promises', () => ({ lookup: network.lookup }));
vi.mock('node:http', () => ({ default: { request: network.httpRequest } }));
vi.mock('node:https', () => ({ default: { request: network.httpsRequest } }));
import { isPublicMetadataAddress, PublicHtmlReader, resolvePublicUrl } from '../../../src/infrastructure/external/public-html-reader';

type Plan = {
  status?: number;
  headers?: Record<string, string>;
  chunks?: Array<Buffer | string>;
  hold?: boolean;
  error?: string;
};
type MockResponse = EventEmitter & { statusCode: number; headers: Record<string, string>; destroyed: boolean; destroy: ReturnType<typeof vi.fn> };
type MockRequest = EventEmitter & { destroyed: boolean; end: ReturnType<typeof vi.fn>; destroy: ReturnType<typeof vi.fn> };
let plans: Plan[];
let responses: MockResponse[];
let requests: MockRequest[];
const publicAddress = { address: '93.184.216.34', family: 4 };

function request(_url: URL, _options: unknown, callback: (response: MockResponse) => void) {
  const plan = plans.shift();
  if (!plan) throw new Error('Unexpected mocked request');
  const outgoing = new EventEmitter() as MockRequest;
  outgoing.destroyed = false;
  outgoing.destroy = vi.fn(() => { outgoing.destroyed = true; });
  outgoing.end = vi.fn(() => queueMicrotask(() => {
    if (outgoing.destroyed) return;
    if (plan.error) { outgoing.emit('error', new Error(plan.error)); return; }
    const incoming = new EventEmitter() as MockResponse;
    incoming.statusCode = plan.status ?? 200;
    incoming.headers = plan.headers ?? { 'content-type': 'text/html; charset=utf-8' };
    incoming.destroyed = false;
    incoming.destroy = vi.fn(() => { incoming.destroyed = true; incoming.emit('close'); });
    responses.push(incoming);
    callback(incoming);
    for (const chunk of plan.chunks ?? ['<head><title>News</title></head><body>Private body</body>']) {
      if (incoming.destroyed) break;
      incoming.emit('data', chunk);
    }
    if (!incoming.destroyed && !plan.hold) incoming.emit('end');
  }));
  requests.push(outgoing);
  return outgoing;
}

describe('PublicHtmlReader', () => {
  beforeEach(() => {
    plans = [];
    responses = [];
    requests = [];
    network.lookup.mockReset().mockResolvedValue([publicAddress]);
    network.httpRequest.mockReset().mockImplementation(request);
    network.httpsRequest.mockReset().mockImplementation(request);
  });
  afterEach(() => { vi.useRealTimers(); });

  it('reads only the head across UTF-8/chunk boundaries and stops the connection', async () => {
    const html = Buffer.from('<html><head><title>Información</title></head><body>Do not retain this body</body>');
    const accent = html.indexOf(Buffer.from('ó'));
    plans.push({ chunks: [html.subarray(0, accent + 1), html.subarray(accent + 1, accent + 10), html.subarray(accent + 10)] });
    const result = await new PublicHtmlReader().readHead('https://news.example/article');
    expect(result).toEqual({ html: '<html><head><title>Información</title></head>', url: 'https://news.example/article' });
    expect(responses[0].destroy).toHaveBeenCalledOnce();
    expect(requests[0].destroy).toHaveBeenCalledOnce();
  });

  it('cuts before body when the feed page omits the closing head tag', async () => {
    plans.push({ chunks: ['<html><head><meta property="og:image" content="/photo.jpg"><bo', 'dy class="article">Article body'] });
    const { html } = await new PublicHtmlReader().readHead('https://news.example/article');
    expect(html).toBe('<html><head><meta property="og:image" content="/photo.jpg">');
    expect(html).not.toContain('Article body');
  });

  it('does not mistake comments, scripts or quoted attributes for head/body delimiters', async () => {
    const head = '<head><!-- <body> -->' +
      '<script type="application/ld+json">{"text":"</head><body>"}</script>' +
      '<style>p:before{content:"<body>"}</style><meta content="<body>" name="description">' +
      '<meta property="og:image" content="https://images.example/photo.jpg"></head>';
    plans.push({ chunks: [head.slice(0, 9), head.slice(9, 47), head.slice(47, 74), head.slice(74) + '<body>Hidden</body>'] });
    expect((await new PublicHtmlReader().readHead('https://news.example/article')).html).toBe(head);
  });

  it('pins the validated address and uses identifiable, identity-encoded requests', async () => {
    network.lookup.mockResolvedValue([publicAddress, { address: '2606:4700:4700::1111', family: 6 }]);
    plans.push({});
    await new PublicHtmlReader().readHead('https://news.example/article');
    expect(network.lookup).toHaveBeenCalledOnce();
    const options = network.httpsRequest.mock.calls[0][1];
    expect(options).toMatchObject({ method: 'GET', agent: false, headers: { Accept: 'text/html', 'Accept-Encoding': 'identity' } });
    expect(options.headers['User-Agent']).toMatch(/^VerityNews\/.*metadata/);
    expect(options.headers['User-Agent']).not.toContain('Mozilla');
    const callback = vi.fn();
    options.lookup('news.example', { all: true }, callback);
    expect(callback).toHaveBeenCalledWith(null, [publicAddress]);
    callback.mockClear();
    options.lookup('news.example', {}, callback);
    expect(callback).toHaveBeenCalledWith(null, publicAddress.address, publicAddress.family);
    expect(network.lookup).toHaveBeenCalledOnce();
  });

  it('accepts a public literal address without consulting DNS and supports HTTP', async () => {
    plans.push({ headers: { 'content-type': 'application/xhtml+xml' } });
    const result = await new PublicHtmlReader().readHead('http://93.184.216.34:80/article');
    expect(result.url).toBe('http://93.184.216.34/article');
    expect(network.lookup).not.toHaveBeenCalled();
    expect(network.httpRequest).toHaveBeenCalledOnce();
    expect(network.httpsRequest).not.toHaveBeenCalled();
  });

  it.each([
    'file:///etc/passwd', 'ftp://news.example/file', 'https://name:password@news.example/',
    'https://news.example/#section', 'https://news.example/#', 'https://news.example:8443/',
    'http://127.1/', 'https://[::1]/', 'https://localhost./', 'https://news.internal/',
  ])('rejects unsafe URLs before DNS or HTTP: %s', async url => {
    await expect(new PublicHtmlReader().readHead(url)).rejects.toMatchObject({ reason: 'unsafe-url' });
    expect(network.lookup).not.toHaveBeenCalled();
    expect(network.httpRequest).not.toHaveBeenCalled();
    expect(network.httpsRequest).not.toHaveBeenCalled();
  });

  it.each(['10.0.0.1', '100.64.0.1', '169.254.169.254', '172.16.0.1', '192.168.0.1', '192.0.2.1', '198.18.0.1', '198.51.100.1', '203.0.113.1', '224.0.0.1', '255.255.255.255', '::', '::ffff:8.8.8.8', 'fc00::1', 'fe80::1', '2001:db8::1', '2002::1', '3ffe::1'])('denies private/reserved addresses: %s', address => {
    expect(isPublicMetadataAddress(address)).toBe(false);
  });

  it('rejects the entire DNS result if any address is private', async () => {
    network.lookup.mockResolvedValue([publicAddress, { address: '10.0.0.1', family: 4 }]);
    await expect(new PublicHtmlReader().readHead('https://news.example/')).rejects.toMatchObject({ reason: 'unsafe-url' });
    expect(network.httpsRequest).not.toHaveBeenCalled();
  });

  it('revalidates each redirect, returns the final URL and allows at most three hops', async () => {
    plans.push({ status: 301, headers: { location: '/second' } }, { status: 302, headers: { location: 'https://other.example/third' } }, { status: 307, headers: { location: '/final' } }, {});
    const result = await new PublicHtmlReader().readHead('https://news.example/article');
    expect(result.url).toBe('https://other.example/final');
    expect(network.lookup).toHaveBeenCalledTimes(4);
    expect(network.httpsRequest).toHaveBeenCalledTimes(4);
    expect(requests.every(item => item.destroyed)).toBe(true);
  });

  it('does not follow a fourth redirect', async () => {
    plans.push(...Array.from({ length: 4 }, () => ({ status: 302, headers: { location: '/again' } })));
    await expect(new PublicHtmlReader().readHead('https://news.example/')).rejects.toMatchObject({ reason: 'redirect' });
    expect(network.httpsRequest).toHaveBeenCalledTimes(4);
  });

  it('blocks redirects to private IPs and DNS rebinding to private targets', async () => {
    plans.push({ status: 302, headers: { location: 'https://other.example/private' } });
    network.lookup.mockResolvedValueOnce([publicAddress]).mockResolvedValueOnce([{ address: '192.168.1.1', family: 4 }]);
    await expect(new PublicHtmlReader().readHead('https://news.example/')).rejects.toMatchObject({ reason: 'unsafe-url' });
    expect(network.httpsRequest).toHaveBeenCalledOnce();
  });

  it.each([
    { status: 403, headers: { 'content-type': 'text/html' }, reason: 'http' },
    { headers: { 'content-type': 'application/json' }, reason: 'content-type' },
    { headers: {}, reason: 'content-type' },
    { headers: { 'content-type': 'text/html', 'content-encoding': 'gzip' }, reason: 'encoding' },
  ])('rejects non-HTML or inaccessible responses ($reason)', async ({ reason, ...plan }) => {
    plans.push(plan);
    await expect(new PublicHtmlReader().readHead('https://news.example/')).rejects.toMatchObject({ reason });
    expect(responses[0].destroyed).toBe(true);
  });

  it('rejects an oversized head instead of downloading or returning article content', async () => {
    plans.push({ chunks: ['<head>', Buffer.alloc(512 * 1024, 'x'), '</head>'] });
    await expect(new PublicHtmlReader().readHead('https://news.example/')).rejects.toMatchObject({ reason: 'size' });
    expect(requests[0].destroyed).toBe(true);
  });

  it('accepts a head at exactly 512 KiB and ignores the declared full-page length', async () => {
    const head = '<head>' + ' '.repeat(512 * 1024 - '<head></head>'.length) + '</head>';
    plans.push({ headers: { 'content-type': 'text/html', 'content-length': '9999999' }, chunks: [head] });
    expect((await new PublicHtmlReader().readHead('https://news.example/')).html).toBe(head);
  });

  it('does not return an undelimited whole document at EOF', async () => {
    plans.push({ chunks: ['<html><h1>Article body without a head</h1></html>'] });
    await expect(new PublicHtmlReader().readHead('https://news.example/')).rejects.toMatchObject({ reason: 'incomplete-head' });
  });

  it('includes DNS in the single eight-second deadline', async () => {
    vi.useFakeTimers();
    network.lookup.mockImplementation(() => new Promise(() => undefined));
    const pending = new PublicHtmlReader().readHead('https://news.example/');
    const check = expect(pending).rejects.toMatchObject({ reason: 'timeout' });
    await vi.advanceTimersByTimeAsync(8000);
    await check;
    expect(network.httpsRequest).not.toHaveBeenCalled();
  });

  it('does not reset the deadline after redirects', async () => {
    vi.useFakeTimers();
    network.lookup.mockImplementation(() => new Promise(resolve => setTimeout(() => resolve([publicAddress]), 3000)));
    plans.push({ status: 302, headers: { location: '/second' } }, { status: 302, headers: { location: '/third' } });
    const check = expect(new PublicHtmlReader().readHead('https://news.example/')).rejects.toMatchObject({ reason: 'timeout' });
    await vi.advanceTimersByTimeAsync(8000);
    await check;
    expect(network.httpsRequest).toHaveBeenCalledTimes(2);
  });

  it('does not start HTTP when a DNS result arrives after the deadline', async () => {
    vi.useFakeTimers();
    network.lookup.mockImplementation(() => new Promise(resolve => setTimeout(() => resolve([publicAddress]), 9000)));
    const check = expect(new PublicHtmlReader().readHead('https://news.example/')).rejects.toMatchObject({ reason: 'timeout' });
    await vi.advanceTimersByTimeAsync(8000);
    await check;
    await vi.advanceTimersByTimeAsync(1000);
    expect(network.httpsRequest).not.toHaveBeenCalled();
  });

  it('aborts an open response at the total deadline', async () => {
    vi.useFakeTimers();
    plans.push({ chunks: ['<head><title>Slow'], hold: true });
    const check = expect(new PublicHtmlReader().readHead('https://news.example/')).rejects.toMatchObject({ reason: 'timeout' });
    await vi.advanceTimersByTimeAsync(8000);
    await check;
    expect(requests[0].destroyed).toBe(true);
    expect(responses[0].destroyed).toBe(true);
  });

  it('does not expose upstream URL/error text and never retries a failed request', async () => {
    plans.push({ error: 'Failed https://secret.example/?token=do-not-log' });
    const error = await new PublicHtmlReader().readHead('https://news.example/').catch(value => value);
    expect(error.message).toBe('Public HTML metadata read failed (network).');
    expect(error.cause).toBeUndefined();
    expect(network.httpsRequest).toHaveBeenCalledOnce();
  });

  it('exports the same public resolver for image validation without fetching the image', async () => {
    const result = await resolvePublicUrl('https://images.example/photo.jpg');
    expect(result.url.href).toBe('https://images.example/photo.jpg');
    expect(result.addresses).toEqual([publicAddress]);
    expect(network.httpsRequest).not.toHaveBeenCalled();
    network.lookup.mockResolvedValueOnce([{ address: '127.0.0.1', family: 4 }]);
    await expect(resolvePublicUrl('https://images.example/private.jpg')).rejects.toMatchObject({ reason: 'unsafe-url' });
  });
});
