import { lookup } from 'node:dns/promises';
import type { LookupAddress } from 'node:dns';
import { BlockList, isIP } from 'node:net';
import http, { type ClientRequest, type IncomingMessage } from 'node:http';
import https from 'node:https';
import { StringDecoder } from 'node:string_decoder';

const MAX_BYTES = 512 * 1024;
const DEADLINE_MS = 8000;
const MAX_REDIRECTS = 3;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const blocked = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 3],
] as Array<[string, number]>) blocked.addSubnet(address, prefix, 'ipv4');
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
for (const [address, prefix] of [
  ['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3ffe::', 16], ['3fff::', 20],
] as Array<[string, number]>) blocked.addSubnet(address, prefix, 'ipv6');

type Failure = 'unsafe-url' | 'dns' | 'timeout' | 'redirect' | 'http' | 'encoding' | 'content-type' | 'size' | 'incomplete-head' | 'network';

/** Messages and causes never contain untrusted URLs or upstream error text. */
export class PublicHtmlReadError extends Error {
  constructor(readonly reason: Failure) {
    super(`Public HTML metadata read failed (${reason}).`);
    this.name = 'PublicHtmlReadError';
  }
}

export function isPublicMetadataAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, 'ipv4');
  return family === 6 && globalV6.check(address, 'ipv6') && !blocked.check(address, 'ipv6');
}

export function parsePublicMetadataUrl(value: string): URL {
  if (typeof value !== 'string' || value.length > 8192) throw new PublicHtmlReadError('unsafe-url');
  let url: URL;
  try { url = new URL(value); } catch { throw new PublicHtmlReadError('unsafe-url'); }
  const hostname = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.href.includes('#') ||
      (url.port && !['80', '443'].includes(url.port)) || !hostname ||
      /(?:^|\.)(?:localhost|local|internal)$/.test(hostname) ||
      (isIP(hostname) !== 0 && !isPublicMetadataAddress(hostname))) throw new PublicHtmlReadError('unsafe-url');
  return url;
}

async function beforeAbort<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) throw new PublicHtmlReadError('timeout');
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(new PublicHtmlReadError('timeout'));
    signal.addEventListener('abort', abort, { once: true });
    operation.then(value => {
      signal.removeEventListener('abort', abort);
      resolve(value);
    }, () => {
      signal.removeEventListener('abort', abort);
      reject(new PublicHtmlReadError('dns'));
    });
  });
}

async function publicTarget(value: string, signal: AbortSignal) {
  const url = parsePublicMetadataUrl(value);
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  const family = isIP(hostname);
  const addresses: LookupAddress[] = family
    ? [{ address: hostname, family }]
    : await beforeAbort(lookup(hostname, { all: true, verbatim: true }), signal);
  if (signal.aborted) throw new PublicHtmlReadError('timeout');
  if (!addresses.length || addresses.some(address => isIP(address.address) !== address.family || !isPublicMetadataAddress(address.address))) {
    throw new PublicHtmlReadError('unsafe-url');
  }
  return { url, addresses };
}

/** Public destination validation for extracted image URLs; makes no HTTP request. */
export async function resolvePublicUrl(value: string): Promise<{ url: URL; addresses: LookupAddress[] }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEADLINE_MS);
  try { return await publicTarget(value, controller.signal); }
  catch (error) {
    if (error instanceof PublicHtmlReadError) throw error;
    throw new PublicHtmlReadError('dns');
  } finally { clearTimeout(timer); }
}

/** Incremental lexical scan: ignores delimiters inside comments and raw-text elements. */
class HeadBoundary {
  private cursor = 0;
  private start = 0;
  private mode: 'normal' | 'comment' | 'tag' | 'raw' = 'normal';
  private quote = '';
  private rawName = '';

  scan(html: string): number | undefined {
    while (this.cursor < html.length) {
      if (this.mode === 'comment') {
        const end = html.indexOf('-->', this.cursor);
        if (end < 0) { this.cursor = Math.max(this.cursor, html.length - 2); return undefined; }
        this.cursor = end + 3;
        this.mode = 'normal';
        continue;
      }
      if (this.mode === 'raw') {
        const closing = new RegExp(`</${this.rawName}(?=[\\s/>])`, 'ig');
        closing.lastIndex = this.cursor;
        const match = closing.exec(html);
        if (!match) { this.cursor = Math.max(this.cursor, html.length - this.rawName.length - 4); return undefined; }
        this.cursor = match.index;
        this.mode = 'normal';
        continue;
      }
      if (this.mode === 'normal') {
        const start = html.indexOf('<', this.cursor);
        if (start < 0) { this.cursor = html.length; return undefined; }
        const prefix = html.slice(start, start + 4);
        if (prefix.length < 4 && '<!--'.startsWith(prefix)) { this.cursor = start; return undefined; }
        if (prefix === '<!--') { this.cursor = start + 4; this.mode = 'comment'; continue; }
        this.start = start;
        this.cursor = start + 1;
        this.quote = '';
        this.mode = 'tag';
      }
      while (this.cursor < html.length && this.mode === 'tag') {
        const char = html[this.cursor++];
        if (this.quote) {
          if (char === this.quote) this.quote = '';
          continue;
        }
        if (char === '"' || char === "'") { this.quote = char; continue; }
        if (char !== '>') continue;
        const tag = /^<(\/?)([a-z][a-z0-9:-]*)(?=[\s/>])/i.exec(html.slice(this.start, this.cursor));
        this.mode = 'normal';
        if (!tag) continue;
        const name = tag[2].toLowerCase();
        if (tag[1] && name === 'head') return this.cursor;
        if (!tag[1] && name === 'body') return this.start;
        if (!tag[1] && ['script', 'style', 'title', 'textarea'].includes(name)) {
          this.rawName = name;
          this.mode = 'raw';
        }
      }
    }
    return undefined;
  }
}

type Hop = { html: string } | { location: string };

function readHop(url: URL, address: LookupAddress, signal: AbortSignal): Promise<Hop> {
  return new Promise<Hop>((resolve, reject) => {
    let request: ClientRequest | undefined;
    let response: IncomingMessage | undefined;
    let finished = false;
    let bytes = 0;
    let html = '';
    const decoder = new StringDecoder('utf8');
    const boundary = new HeadBoundary();
    const finish = (result?: Hop, reason?: Failure) => {
      if (finished) return;
      finished = true;
      signal.removeEventListener('abort', abort);
      response?.destroy();
      request?.destroy();
      if (reason) reject(new PublicHtmlReadError(reason));
      else if (result) resolve(result);
      else reject(new PublicHtmlReadError('network'));
    };
    const abort = () => finish(undefined, 'timeout');
    if (signal.aborted) { abort(); return; }
    signal.addEventListener('abort', abort, { once: true });
    try {
      const transport = url.protocol === 'https:' ? https : http;
      request = transport.request(url, {
        method: 'GET', agent: false,
        headers: { Accept: 'text/html', 'Accept-Encoding': 'identity', 'User-Agent': 'VerityNews/2.0 (public metadata reader)' },
        lookup: (_hostname, options, callback) => {
          // Pin the socket to one of the addresses already checked; never resolve twice.
          if (typeof options === 'object' && options.all) {
            (callback as unknown as (error: null, addresses: LookupAddress[]) => void)(null, [address]);
          } else callback(null, address.address, address.family);
        },
      }, incoming => {
        response = incoming;
        if (finished || signal.aborted) {
          incoming.on('error', () => undefined);
          incoming.destroy();
          return;
        }
        incoming.on('error', () => finish(undefined, 'network'));
        incoming.on('aborted', () => finish(undefined, 'network'));
        incoming.on('close', () => { if (!finished) finish(undefined, 'incomplete-head'); });
        const status = incoming.statusCode ?? 0;
        if (REDIRECTS.has(status)) {
          if (typeof incoming.headers.location !== 'string') finish(undefined, 'redirect');
          else finish({ location: incoming.headers.location });
          return;
        }
        if (status < 200 || status >= 300) { finish(undefined, 'http'); return; }
        const encoding = incoming.headers['content-encoding'];
        if (encoding !== undefined && (typeof encoding !== 'string' || encoding.trim().toLowerCase() !== 'identity')) {
          finish(undefined, 'encoding'); return;
        }
        const contentType = incoming.headers['content-type'];
        const mime = typeof contentType === 'string' ? contentType.split(';', 1)[0].trim().toLowerCase() : '';
        if (!['text/html', 'application/xhtml+xml'].includes(mime)) { finish(undefined, 'content-type'); return; }
        incoming.on('data', (value: Buffer | string) => {
          if (finished) return;
          const chunk = Buffer.isBuffer(value) ? value : Buffer.from(value);
          bytes += chunk.length;
          if (bytes > MAX_BYTES) { finish(undefined, 'size'); return; }
          html += decoder.write(chunk);
          const end = boundary.scan(html);
          if (end !== undefined) finish({ html: html.slice(0, end) });
        });
        // A missing head/body delimiter is not permission to return a whole article.
        incoming.on('end', () => finish(undefined, 'incomplete-head'));
      });
      request.on('error', () => finish(undefined, 'network'));
      if (finished) request.destroy();
      else request.end();
    } catch { finish(undefined, 'network'); }
  });
}

export class PublicHtmlReader {
  async readHead(value: string): Promise<{ html: string; url: string }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DEADLINE_MS);
    try {
      let destination = value;
      for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
        const { url, addresses } = await publicTarget(destination, controller.signal);
        const hop = await readHop(url, addresses[0], controller.signal);
        if ('html' in hop) return { html: hop.html, url: url.href };
        if (redirects === MAX_REDIRECTS) throw new PublicHtmlReadError('redirect');
        try { destination = new URL(hop.location, url).href; } catch { throw new PublicHtmlReadError('unsafe-url'); }
      }
      throw new PublicHtmlReadError('redirect');
    } catch (error) {
      if (error instanceof PublicHtmlReadError) throw error;
      throw new PublicHtmlReadError('network');
    } finally { clearTimeout(timer); }
  }
}
