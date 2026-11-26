import { afterEach, describe, expect, it, vi } from 'vitest';
import { discoverLocalSources, discoverRssSource } from '@/lib/api';

afterEach(() => { vi.restoreAllMocks(); });

describe('source discovery API authentication', () => {
  it.each([undefined, '', '   '])('refuses RSS discovery without a usable token (%s), before fetching', async token => {
    const fetch = vi.spyOn(global, 'fetch');
    await expect(discoverRssSource('Example', token)).rejects.toThrow(/Inicia sesión/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([undefined, '', '   '])('refuses local discovery without a usable token (%s), before fetching', async token => {
    const fetch = vi.spyOn(global, 'fetch');
    await expect(discoverLocalSources('Madrid', 10, token)).rejects.toThrow(/Inicia sesión/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('passes the provided RSS token and preserves its request and result', async () => {
    const fetch = vi.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify({ success: true, data: { rssUrl: 'https://example.test/rss' } }), { status: 200 }));
    await expect(discoverRssSource('Example', 'fresh-rss-token')).resolves.toBe('https://example.test/rss');
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/api/sources/discover'), expect.objectContaining({ method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer fresh-rss-token' }, body: JSON.stringify({ query: 'Example' }) }));
  });

  it('passes the current local token and preserves limits and sources', async () => {
    const sources = [{ name: 'Example', rssUrl: 'https://example.test/rss', url: 'https://example.test', region: 'Madrid', verified: true }];
    const fetch = vi.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify({ success: true, data: { sources } }), { status: 200 }));
    await expect(discoverLocalSources('Madrid', 5, 'fresh-local-token')).resolves.toEqual(sources);
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/api/sources/discover-local'), expect.objectContaining({ method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer fresh-local-token' }, body: JSON.stringify({ location: 'Madrid', limit: 5 }) }));
  });
});
