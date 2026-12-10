import { describe, expect, it } from 'vitest';
import { identifyPublisher } from '../../../src/domain/services/publisher-identity';
import { isAllowedFeedCategory } from '../../../src/domain/services/feed-category-policy';
describe('Publisher identity and national scope', () => {
  it('uses the real publisher and distinguishes sub-brands and CDN hosts', () => {
    expect(identifyPublisher('https://elpais.com/espana/news')).toEqual({ name: 'El País', id: 'elpais' });
    expect(identifyPublisher('https://cincodias.elpais.com/companias/news')?.name).toBe('Cinco Días');
    expect(identifyPublisher('https://www.elespanol.com/invertia/news')?.name).toBe('Invertia');
    expect(identifyPublisher('https://vanitatis.elconfidencial.com/news')?.name).toBe('Vanitatis');
    expect(identifyPublisher('https://e00-elmundo.uecdn.es/feed.xml')?.name).toBe('El Mundo');
  });
  it('does not trust publisher names placed in a path or a deceptive hostname', () => {
    expect(identifyPublisher('https://evil.example/elpais.com')).toBeNull();
    expect(identifyPublisher('https://elpais.com.evil.example/news')).toBeNull();
  });
  it('keeps domestic reporting about foreign affairs but excludes explicit world sections', () => {
    expect(isAllowedFeedCategory('espana', 'https://www.europapress.es/nacional/noticia-israel.html')).toBe(true);
    expect(isAllowedFeedCategory('espana', 'https://www.europapress.es/internacional/noticia-israel.html')).toBe(false);
    expect(isAllowedFeedCategory('espana', 'https://medio.example/mundo/news')).toBe(false);
    expect(isAllowedFeedCategory('internacional', 'https://medio.example/mundo/news')).toBe(true);
  });
});
