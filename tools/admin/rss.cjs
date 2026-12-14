'use strict';
// Same boundary for both domains. Parse XML only after the entire bounded public
// response has arrived. No proxy credentials, cookies or headers from callers.
const dns = require('node:dns/promises');
const { BlockList, isIP } = require('node:net');
const http = require('node:http');
const https = require('node:https');

const blocked = new BlockList();
for (const [prefix, bits] of [
  ['0.0.0.0',8], ['10.0.0.0',8], ['100.64.0.0',10], ['127.0.0.0',8],
  ['169.254.0.0',16], ['172.16.0.0',12], ['192.0.0.0',24], ['192.0.2.0',24],
  ['192.88.99.0',24], ['192.168.0.0',16], ['198.18.0.0',15], ['198.51.100.0',24],
  ['203.0.113.0',24], ['224.0.0.0',3],
]) blocked.addSubnet(prefix, bits, 'ipv4');
const unicast = new BlockList();
unicast.addSubnet('2000::', 3, 'ipv6');
for (const [prefix, bits] of [
  ['2001::',23], ['2001:db8::',32], ['2002::',16], ['3ffe::',16], ['3fff::',20],
]) blocked.addSubnet(prefix, bits, 'ipv6');

function allowedAddress(address, family) {
  if (family !== isIP(address)) return false;
  if (family === 4) return !blocked.check(address, 'ipv4');
  return family === 6 && unicast.check(address, 'ipv6') && !blocked.check(address, 'ipv6');
}

const unsafe = () => new Error('UNSAFE_FEED_URL');
function validateRssUrl(value) {
  if (typeof value !== 'string' || value.length > 2048 || !/^https?:\/\//i.test(value) ||
      /[\s\\#\u0000-\u001f\u007f]/.test(value)) throw unsafe();
  let url;
  try { url = new URL(value); } catch { throw unsafe(); }
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  const family = isIP(host);
  if (!host || url.port || url.username || url.password || url.href.length > 2048 ||
      (family ? !allowedAddress(host, family) : !host.includes('.') ||
       /(?:^|\.)(?:localhost|local|internal|home\.arpa|lan)$/.test(host))) throw unsafe();
  // Public RSS only. Avoid storing common signed or authenticated feed URLs.
  for (const key of url.searchParams.keys()) {
    if (/^(?:(?:access[_-]?)?token|secret|password|pass|key|api[_-]?key|auth|signature|x-amz-.+)$/i.test(key)) throw unsafe();
  }
  return url.href;
}

async function resolveTarget(url, signal) {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const family = isIP(host);
  if (family) return [{address: host, family}]; // already checked by validateRssUrl
  let abort;
  try {
    const addresses = await Promise.race([
      dns.lookup(host, {all: true, verbatim: true}),
      new Promise((_, reject) => {
        abort = () => reject(new Error('RSS_TIMEOUT'));
        signal.addEventListener('abort', abort, {once:true});
      }),
    ]);
    if (!addresses.length || !addresses.every(a => allowedAddress(a.address, a.family))) throw unsafe();
    return addresses;
  } finally { signal.removeEventListener('abort', abort); }
}

const maxBytes = 2 * 1024 * 1024;
function readHop(url, addresses, signal) {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === 'https:' ? https : http;
    const req = transport.request(url, {
      method:'GET', agent:false, signal,
      headers:{
        Accept:'application/rss+xml, application/atom+xml, application/xml, text/xml, */*;q=0.1',
        'Accept-Encoding':'identity', 'User-Agent':'VerityNews/2.0 (RSS reader)',
      },
      lookup: (_name, options, done) => {
        if (options?.all) done(null, addresses);
        else done(null, addresses[0].address, addresses[0].family);
      },
    }, response => {
      const stop = code => { reject(new Error(code)); response.destroy(); };
      response.on('error', () => reject(new Error('RSS_NETWORK')));
      response.on('aborted', () => reject(new Error('RSS_NETWORK')));
      const status = response.statusCode || 0;
      if ([301,302,303,307,308].includes(status)) {
        const location = response.headers.location;
        if (!location) return stop('RSS_REDIRECT');
        resolve({location});
        response.destroy();
        return;
      }
      if (status < 200 || status >= 300) return stop('RSS_HTTP');
      if (response.headers['content-encoding'] && response.headers['content-encoding'] !== 'identity') return stop('RSS_ENCODING');
      if (Number(response.headers['content-length']) > maxBytes) return stop('RSS_SIZE');
      const chunks = [];
      let size = 0;
      response.on('data', chunk => {
        size += chunk.length;
        if (size > maxBytes) return stop('RSS_SIZE');
        chunks.push(chunk);
      });
      response.on('end', () => {
        const xml = Buffer.concat(chunks).toString('utf8');
        if (!response.complete || /<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml)) return stop('RSS_XML');
        resolve({xml});
      });
    });
    req.on('error', () => reject(new Error('RSS_NETWORK')));
    req.end();
  });
}

async function fetchRssXml(value) {
  const signal = AbortSignal.timeout(10000); // one deadline, including DNS and redirects
  try {
    let next = value;
    for (let hop = 0; hop <= 3; hop++) {
      const url = new URL(validateRssUrl(next));
      signal.throwIfAborted();
      const addresses = await resolveTarget(url, signal);
      signal.throwIfAborted();
      const result = await readHop(url, addresses, signal);
      if ('xml' in result) return result.xml;
      const redirect = new URL(result.location, url);
      if (url.protocol === 'https:' && redirect.protocol !== 'https:') throw unsafe();
      next = redirect.href;
    }
    throw new Error('RSS_REDIRECT');
  } catch (error) {
    if (signal.aborted) throw new Error('RSS_TIMEOUT');
    if (/^(?:UNSAFE_FEED_URL|RSS_(?:HTTP|XML|REDIRECT|SIZE|ENCODING))$/.test(error?.message)) throw error;
    throw new Error('RSS_NETWORK');
  }
}
module.exports = {validateRssUrl, fetchRssXml};
