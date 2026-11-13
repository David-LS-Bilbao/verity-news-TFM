import { lookup } from 'node:dns/promises';
import type { LookupAddress } from 'node:dns';
import { BlockList, isIP } from 'node:net';
import http from 'node:http';
import https from 'node:https';
import Parser from 'rss-parser';
import { IExternalFeedReader } from '../../application/contracts/IExternalFeedReader';

const blocked = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 3],
] as Array<[string, number]>) blocked.addSubnet(address, prefix, 'ipv4');
const globalV6 = new BlockList(); globalV6.addSubnet('2000::', 3, 'ipv6');
for (const [address, prefix] of [
  ['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20],
] as Array<[string, number]>) blocked.addSubnet(address, prefix, 'ipv6');

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, 'ipv4');
  // Only global unicast; this also denies IPv4-mapped IPv6 and transition ranges.
  return family === 6 && globalV6.check(address, 'ipv6') && !blocked.check(address, 'ipv6');
}

export class UnsafeFeedUrlError extends Error {
  constructor() { super('Feed URL must use HTTP(S) and a public destination'); }
}

export function parsePublicFeedUrl(value: string): URL {
  let url: URL;
  try { url = new URL(value); } catch { throw new UnsafeFeedUrlError(); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.hash) throw new UnsafeFeedUrlError();
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  if (!hostname || hostname.toLowerCase() === 'localhost' || hostname.toLowerCase().endsWith('.localhost')) throw new UnsafeFeedUrlError();
  if (isIP(hostname) && !isPublicAddress(hostname)) throw new UnsafeFeedUrlError();
  return url;
}

async function lookupWithDeadline(hostname: string): Promise<LookupAddress[]> {
  let deadline: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      lookup(hostname, { all: true, verbatim: true }),
      new Promise<never>((_resolve, reject) => { deadline = setTimeout(() => reject(new Error('Feed DNS timeout')), 5000); }),
    ]);
  } finally { if (deadline) clearTimeout(deadline); }
}

export async function resolvePublicFeedUrl(value: string) {
  const url = parsePublicFeedUrl(value);
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(hostname) ? [{ address: hostname, family: isIP(hostname) }]
    : await lookupWithDeadline(hostname);
  if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) throw new UnsafeFeedUrlError();
  return { url, addresses };
}

/** Resolves once per hop; the socket uses only validated addresses, never a second DNS lookup. */
export async function downloadPublicFeed(value: string, redirects = 0): Promise<string> {
  const { url, addresses } = await resolvePublicFeedUrl(value);
  return new Promise<string>((resolve, reject) => {
    const transport = url.protocol === 'https:' ? https : http;
    let delegated = false;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    const req = transport.request(url, {
      method: 'GET', agent: false,
      headers: { Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml', 'Accept-Encoding': 'identity' },
      lookup: (_hostname, options, callback) => {
        // Node can request all addresses when automatic family selection is enabled.
        if (typeof options === 'object' && options.all) {
          (callback as unknown as (error: null, result: typeof addresses) => void)(null, addresses);
        } else callback(null, addresses[0].address, addresses[0].family);
      },
    }, (response) => {
      response.on('error', (error) => { if (!delegated) reject(error); });
      const status = response.statusCode ?? 0;
      if ([301, 302, 303, 307, 308].includes(status)) {
        // End the old socket/body before starting a new hop. Its lifecycle no longer owns the promise.
        delegated = true;
        if (deadline) clearTimeout(deadline);
        response.destroy();
        if (redirects >= 3 || !response.headers.location) { reject(new Error('Feed redirect limit exceeded')); return; }
        let destination: string;
        try { destination = new URL(response.headers.location, url).toString(); } catch { reject(new UnsafeFeedUrlError()); return; }
        void downloadPublicFeed(destination, redirects + 1).then(resolve, reject);
        return;
      }
      if (status < 200 || status >= 300 || (response.headers['content-encoding'] && response.headers['content-encoding'] !== 'identity')) {
        // End the old socket/body before starting a new hop. Its lifecycle no longer owns the promise.
        delegated = true;
        if (deadline) clearTimeout(deadline);
        response.destroy(); reject(new Error('Feed HTTP response rejected')); return;
      }
      const chunks: Buffer[] = []; let size = 0;
      response.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > 2 * 1024 * 1024) { req.destroy(new Error('Feed exceeds 2 MiB limit')); return; }
        chunks.push(chunk);
      });
      response.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      response.on('aborted', () => reject(new Error('Feed response aborted')));
    });
    deadline = setTimeout(() => req.destroy(new Error('Feed download timeout')), 8000);
    req.on('close', () => clearTimeout(deadline));
    req.on('error', (error) => { if (!delegated) reject(error); });
    req.end();
  });
}

export class SafeFeedReader implements IExternalFeedReader {
  private readonly parser = new Parser();
  async read(url: string) {
    const xml = await downloadPublicFeed(url);
    const feed = await this.parser.parseString(xml);
    return { items: feed.items };
  }
}
