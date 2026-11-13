import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
const dns = vi.hoisted(() => ({ lookup: vi.fn() }));
vi.mock('dns', () => dns);
import { UrlValidator } from '../../src/shared/utils/url-validator';
import { DiscoverLocalSourcesUseCase } from '../../src/application/use-cases/discover-local-sources.usecase';
import type { IGeminiClient } from '../../src/domain/services/gemini-client.interface';
beforeEach(() => { vi.clearAllMocks(); dns.lookup.mockImplementation((_host, callback) => callback(null, { address: '8.8.8.8' })); DiscoverLocalSourcesUseCase.clearCache(); });
afterEach(() => vi.useRealTimers());
describe('legacy URL security boundary', () => {
 it.each(['bad url','ftp://public.test/file','http://localhost/path','http://metadata.google.internal','http://metadata','http://169.254.169.254'])('rejects unsafe URL before HTTP activity %s',async url=>{await expect(UrlValidator.validate(url)).rejects.toHaveProperty('name','SecurityError');expect(dns.lookup).not.toHaveBeenCalled();});
 it.each(['10.0.0.1','172.16.0.1','172.31.255.255','192.168.1.2','127.0.0.2','169.254.5.5','0.0.0.0','::1','fe80::2','fc00::1','fd00::3'])('rejects a domain resolving to private address %s',async address=>{dns.lookup.mockImplementation((_host, callback)=>callback(null,{address}));await expect(UrlValidator.validate('https://public.test/path')).rejects.toHaveProperty('errorCode','SSRF_BLOCKED');});
 it.each(['8.8.8.8','172.15.255.255','172.32.0.1','2606:4700::1111'])('accepts a public DNS result %s',async address=>{dns.lookup.mockImplementation((_host, callback)=>callback(null,{address}));await expect(UrlValidator.validate('https://public.test')).resolves.toBe(true);});
 it('reports DNS failure distinctly',async()=>{dns.lookup.mockImplementation((_host, callback)=>callback(Error('fixture resolution failure')));await expect(UrlValidator.validate('https://missing.test')).rejects.toHaveProperty('errorCode','DNS_RESOLUTION_FAILED');});
 it.each([['invalid',false],['file:///x',false],['http://localhost',false],['http://192.168.4.1',false],['http://127.5.2.1',false],['https://example.test',true],['http://8.8.8.8',true]])('prefilters %s without DNS', (url,safe)=>{expect(UrlValidator.quickCheck(url as string)).toBe(safe);expect(dns.lookup).not.toHaveBeenCalled();});
});
describe('discovery parsing and bounded cache behavior',()=>{
 function client(response:string){const generateGeneralResponse=vi.fn().mockResolvedValue(response);return {generateGeneralResponse,service:new DiscoverLocalSourcesUseCase({generateGeneralResponse} as unknown as IGeminiClient)};}
 it('filters malformed entries and preserves unverified sources and region fallback',async()=>{
  const x=client('```json\n'+JSON.stringify({sources:[null,{}, {name:'',url:'https://x.test',rssUrl:'https://x.test/rss'}, {name:'Missing RSS',url:'https://x.test'}, {name:'Wrong scheme',url:'ftp://x.test',rssUrl:'https://x.test/rss'}, {name:'Local',url:'https://x.test',rssUrl:'https://x.test/rss',verified:false}, {name:'Regional',url:'https://r.test',rssUrl:'https://r.test/rss',region:'Provincia',verified:true}]})+'\n```');
  const result=await x.service.execute({location:'Bilbao',limit:4});
  expect(result.sources).toEqual([{name:'Local',url:'https://x.test',rssUrl:'https://x.test/rss',region:'Bilbao',verified:false},{name:'Regional',url:'https://r.test',rssUrl:'https://r.test/rss',region:'Provincia',verified:true}]);
  expect(result.fromCache).toBe(false);expect(x.generateGeneralResponse.mock.calls[0][2]).toMatchObject({operationKey:'local_source_discovery',promptKey:'LOCAL_SOURCES_DISCOVERY_PROMPT',metadata:{locationLength:6,limit:4,cacheHit:false}});
 });
 it.each(['not JSON','{}','{"sources":null}','{"sources":{}}'])('degrades malformed provider output to an empty result %s',async response=>{const x=client(response);expect((await x.service.execute({location:'Bilbao',limit:2})).sources).toEqual([]);});
 it('reuses normalized location cache but refreshes after its seven-day lifetime',async()=>{
  vi.useFakeTimers();vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));const x=client('{"sources":[]}');await x.service.execute({location:'Bilbao',limit:3});expect((await x.service.execute({location:' BILBAO ',limit:3})).fromCache).toBe(true);expect(x.generateGeneralResponse).toHaveBeenCalledTimes(1);expect(DiscoverLocalSourcesUseCase.getCacheStats()).toEqual({size:1,locations:['bilbao']});vi.setSystemTime(new Date('2026-01-08T00:00:00Z'));expect((await x.service.execute({location:'Bilbao',limit:3})).fromCache).toBe(false);expect(x.generateGeneralResponse).toHaveBeenCalledTimes(2);DiscoverLocalSourcesUseCase.clearCache();expect(DiscoverLocalSourcesUseCase.getCacheStats().size).toBe(0);
 });
 it('preserves explicit observability overrides and propagates provider outages without caching',async()=>{
  const x=client('{"sources":[]}');await x.service.execute({location:'Bilbao',limit:2,observabilityContext:{operationKey:'custom',promptKey:'key',promptVersion:'v2',promptTemplate:'template',promptSourceFile:'fixture.ts',metadata:{fixture:true}}});expect(x.generateGeneralResponse.mock.calls[0][2]).toMatchObject({operationKey:'custom',promptKey:'key',promptVersion:'v2',promptTemplate:'template',promptSourceFile:'fixture.ts',metadata:{fixture:true}});DiscoverLocalSourcesUseCase.clearCache();x.generateGeneralResponse.mockRejectedValue(Error('offline'));await expect(x.service.execute({location:'Bilbao',limit:2})).rejects.toThrow('offline');expect(DiscoverLocalSourcesUseCase.getCacheStats().size).toBe(0);
 });
});
