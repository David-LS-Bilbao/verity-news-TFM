import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const f = vi.hoisted(() => ({ lookup: vi.fn(), request: vi.fn() }));
vi.mock('node:dns/promises', () => ({ lookup: f.lookup }));
vi.mock('node:http', () => ({ default: { request: f.request } }));
vi.mock('node:https', () => ({ default: { request: f.request } }));
import { downloadPublicFeed, isPublicAddress, SafeFeedReader } from '../../src/infrastructure/network/safe-feed-reader';
let options: any;
function reply(status: number, body = '<rss version="2.0"><channel><title>Fixture</title></channel></rss>', location?: string) {
  f.request.mockImplementationOnce((_url, opts, callback) => {
    options = opts;
    const req: any = new EventEmitter();
    req.destroy = (error) => { req.emit('error', error); req.emit('close'); };
    req.end = () => queueMicrotask(() => {
      const response: any = new EventEmitter(); response.statusCode = status;
      response.headers = location ? { location } : {};
      response.resume = () => {};
      let destroyed = false; response.destroy = () => { destroyed = true; req.emit('close'); };
      callback(response);
      if (!destroyed) { response.emit('data', Buffer.from(body)); response.emit('end'); }
      req.emit('close');
    });
    return req;
  });
}
beforeEach(() => { vi.clearAllMocks(); f.lookup.mockResolvedValue([{ address: '8.8.8.8', family: 4 }]); });
afterEach(() => vi.useRealTimers());
describe('MBA RSS SSRF boundary', () => {
  it.each(['http://127.0.0.1/rss', 'http://2130706433/rss', 'http://0x7f000001/rss', 'http://169.254.169.254/latest', 'http://10.0.0.1/', 'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'file:///etc/passwd', 'ftp://example.com/rss', 'https://user:password@example.com/rss', 'http://localhost/rss'])('rejects unsafe URL %s without a socket', async (url) => {
    await expect(downloadPublicFeed(url)).rejects.toThrow();
    expect(f.request).not.toHaveBeenCalled();
  });
  it.each(['0.0.0.0','127.0.0.1','172.16.0.1','100.64.0.1','192.168.1.1','224.0.0.1','::','::1','fc00::1','fe80::1','::ffff:8.8.8.8','2001:db8::1','2002:808:808::1'])('rejects nonpublic or transition address %s', (ip) => expect(isPublicAddress(ip)).toBe(false));
  it.each(['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111'])('allows public address %s', (ip) => expect(isPublicAddress(ip)).toBe(true));
  it('rejects mixed public/private DNS results', async () => {
    f.lookup.mockResolvedValue([{ address: '8.8.8.8', family: 4 }, { address: '192.168.1.2', family: 4 }]);
    await expect(downloadPublicFeed('https://rss.example.test')).rejects.toThrow();
    expect(f.request).not.toHaveBeenCalled();
  });
  it('pins the validated DNS answer in socket lookup preserving hostname/TLS', async () => {
    reply(200, 'safe-body');
    expect(await downloadPublicFeed('https://rss.example.test')).toBe('safe-body');
    f.lookup.mockResolvedValue([{ address: '127.0.0.1', family: 4 }]);
    const callback = vi.fn(); options.lookup('rss.example.test', {}, callback);
    expect(callback).toHaveBeenCalledWith(null, '8.8.8.8', 4);
    const all = vi.fn(); options.lookup('rss.example.test', { all: true }, all);
    expect(all).toHaveBeenCalledWith(null, [{ address: '8.8.8.8', family: 4 }]);
    expect(f.lookup).toHaveBeenCalledOnce();
    expect(f.request.mock.calls[0][0].hostname).toBe('rss.example.test');
    expect(options.agent).toBe(false);
  });
  it('rejects redirected private destinations before following', async () => {
    reply(302, '', 'http://169.254.169.254/');
    await expect(downloadPublicFeed('https://rss.example.test')).rejects.toThrow();
    expect(f.request).toHaveBeenCalledOnce();
  });
  it('revalidates DNS on redirects and denies rebound answers', async () => {
    f.lookup.mockResolvedValueOnce([{ address: '8.8.8.8', family: 4 }]).mockResolvedValueOnce([{ address: '10.0.0.1', family: 4 }]);
    reply(302, '', '/next');
    await expect(downloadPublicFeed('https://rss.example.test')).rejects.toThrow();
    expect(f.lookup).toHaveBeenCalledTimes(2); expect(f.request).toHaveBeenCalledOnce();
  });
  it('ends the redirect response before following and ignores old socket errors while awaiting the new hop', async () => {
    let destroyOld = vi.fn(); let completeChild: () => void = () => {};
    f.request.mockImplementationOnce((_url, _opts, callback) => {
      const req: any = new EventEmitter(); req.end = () => queueMicrotask(() => {
        const response: any = new EventEmitter(); response.statusCode = 302; response.headers = { location: '/next' };
        response.destroy = destroyOld = vi.fn(() => { req.emit('close'); });
        callback(response);
        req.emit('error', new Error('OLD_SOCKET_FAILURE'));
      }); return req;
    });
    f.request.mockImplementationOnce((_url, _opts, callback) => {
      expect(destroyOld).toHaveBeenCalledOnce();
      const req: any = new EventEmitter(); req.end = () => {
        completeChild = () => { const response: any = new EventEmitter(); response.statusCode = 200; response.headers = {};
          callback(response); response.emit('data', Buffer.from('child')); response.emit('end'); req.emit('close'); };
      }; return req;
    });
    let settled = false; const promise = downloadPublicFeed('https://rss.example.test').finally(() => { settled = true; });
    for (let i = 0; i < 20; i++) await Promise.resolve();
    expect(f.request).toHaveBeenCalledTimes(2); expect(settled).toBe(false);
    completeChild(); expect(await promise).toBe('child');
  });
  it('bounds redirect chains', async () => {
    for (let i = 0; i < 4; i++) reply(302, '', '/next');
    await expect(downloadPublicFeed('https://rss.example.test')).rejects.toThrow('redirect limit');
    expect(f.request).toHaveBeenCalledTimes(4);
  });
  it('bounds payload size', async () => {
    reply(200, 'x'.repeat(2 * 1024 * 1024 + 1));
    await expect(downloadPublicFeed('https://rss.example.test')).rejects.toThrow('2 MiB');
  });
  it('rejects non-success responses', async () => {
    reply(500); await expect(downloadPublicFeed('https://rss.example.test')).rejects.toThrow('HTTP');
  });
  it('parses downloaded XML without rss-parser networking', async () => {
    reply(200); expect((await new SafeFeedReader().read('https://rss.example.test')).items).toEqual([]);
  });
  it('bounds DNS resolution before creating a socket', async () => {
    vi.useFakeTimers(); f.lookup.mockImplementationOnce(() => new Promise(() => {}));
    const promise = downloadPublicFeed('https://rss.example.test');
    const assertion = expect(promise).rejects.toThrow('DNS timeout');
    await vi.advanceTimersByTimeAsync(5000); await assertion;
    expect(f.request).not.toHaveBeenCalled();
  });
  it('has an absolute request deadline', async () => {
    vi.useFakeTimers();
    f.request.mockImplementationOnce(() => {
      const req: any = new EventEmitter(); req.end = () => {};
      req.destroy = (error) => { req.emit('error', error); req.emit('close'); }; return req;
    });
    const promise = downloadPublicFeed('https://rss.example.test');
    const assertion = expect(promise).rejects.toThrow('timeout');
    await vi.advanceTimersByTimeAsync(8000); await assertion;
  });
});
