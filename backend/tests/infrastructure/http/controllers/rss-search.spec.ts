import { describe, it, expect, vi } from 'vitest';
import type { Request, Response } from 'express';
import { SourcesController } from '../../../../src/infrastructure/http/controllers/sources.controller';
import { DisabledGeminiClient } from '../../../../src/infrastructure/external/disabled-gemini.client';
import { searchRss } from '../../../../src/infrastructure/external/rss-search';

const url = 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/portada';
const feed = { id: 'a', name: 'El País', category: 'general', url, version: '0', active: true };
function harness(aiEnabled = false) {
  const client = new DisabledGeminiClient();
  const provider = vi.spyOn(client, 'discoverRssUrl');
  const controller = new SourcesController(client, async () => [feed], aiEnabled);
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
  const run = async (body: object, local = false) => {
    const req = { body, header: () => undefined } as unknown as Request;
    if (local) await controller.discoverLocal(req, res as unknown as Response);
    else await controller.discover(req, res as unknown as Response);
    return res.json.mock.calls.at(-1)?.[0];
  };
  return { run, res, provider };
}
describe('RSS directory', () => {
  it('resolves a known publication even with the AI client disabled', async () => {
    const { run, res, provider } = harness();
    const result = await run({ query: '  EL pais ' });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(result.data.rssUrl).toBe(url);
    expect(result.data.matches[0]).toEqual({ name: 'El País', category: 'general', url, source: 'verity', country: 'ES', website: 'https://elpais.com/' });
    expect(provider).not.toHaveBeenCalled();
  });
  it.each([true, false])('does not contact Gemini for unsuccessful catalogue searches (AI %s)', async enabled => {
    const { run, res, provider } = harness(enabled);
    await run({query: 'NuncaExistente123', catalogOnly: true});
    expect(res.status).toHaveBeenCalledWith(404);
    expect(provider).not.toHaveBeenCalled();
  });
  it('supports international, regional and domain queries without fetching websites', () => {
    expect(searchRss([], 'bbc news').map(item => item.country)).toContain('GB');
    expect(searchRss([], 'El Correo')[0].category).toBe('Local');
    expect(searchRss([], 'theguardian.com')[0].name).toBe('The Guardian');
    expect(searchRss([], '...')).toEqual([]);
  });
  it('honours pauses, URL corrections, unique links and safe DTOs', () => {
    const edited = { ...feed, url: 'https://new.example/rss' };
    const results = searchRss([edited, edited, {...feed,url:'http://localhost/rss'}], 'elpais');
    expect(results.map(x => x.url)).toEqual([edited.url]);
    expect(searchRss([{...feed, active: false}], 'El País').some(x => x.url === url)).toBe(false);
    expect(searchRss([{ ...feed, active: false, name: 'El Correo', url: 'https://www.elcorreo.com/rss/2.0/?section=portada' }], 'Bilbao', true)).toEqual([]);
  });
  it('returns regional candidates without inventing validation status', async () => {
    const { run } = harness();
    const {data} = await run({ location: 'Bilbao', limit: 1 }, true);
    expect(data.sources).toEqual([expect.objectContaining({ name: 'El Correo', verified: false })]);
  });
});
