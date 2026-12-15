import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MediaAtlasReader } from '@/components/media-atlas/media-atlas-reader';
import { mediaContext, mediaHref, safeMediaWebsite } from '@/lib/media-atlas-client';
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
const navigation = vi.hoisted(() => ({ query: '', replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(navigation.query), useRouter: () => ({ replace: navigation.replace }) }));
const countryId = '10000000-0000-4000-8000-000000000001';
const a = '20000000-0000-4000-8000-000000000001', b = '20000000-0000-4000-8000-000000000002';
const alpha = { id: a, name: 'Ágora', websiteUrl: 'https://agora.example', countryId, biasSummary: { status: 'ANALYZED', dominantLabel: 'CENTER', totalPoliticalArticles: 10, totalCompletedAnalyses: 7 } };
const beta = { id: b, name: 'Boletín', websiteUrl: null, countryId, biasSummary: { status: 'INSUFFICIENT_DATA', dominantLabel: null, totalPoliticalArticles: 4, totalCompletedAnalyses: 2 } };
const countries = [{ id: countryId, code: 'ES', name: 'España' }];
const profile = (id: string) => ({ outletId: id, status: id === b ? 'INSUFFICIENT_DATA' : 'ANALYZED', dominantLabel: id === b ? null : 'CENTER', totalPoliticalArticles: 10, totalCompletedAnalyses: id === b ? 2 : 7, minimumSampleRequired: 5, distribution: { LEFT: 0, CENTER_LEFT: 0, CENTER: id === b ? 2 : 7, CENTER_RIGHT: 0, RIGHT: 0, UNCLEAR: 0 } });
function json(data: unknown, status = 200) { return Promise.resolve(new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })); }
function defaultFetch(url: string) {
  if (url.endsWith('/countries')) return json(countries);
  if (url.endsWith('/countries/ES/outlets')) return json([beta, alpha]);
  if (url.endsWith(`/outlets/${a}/bias-profile`)) return json(profile(a));
  if (url.endsWith(`/outlets/${b}/bias-profile`)) return json(profile(b));
  if (url.endsWith(`/outlets/${a}/feeds`)) return json([{ id: '30000000-0000-4000-8000-000000000001', outletId: a, url: 'https://agora.example/rss', category: 'Política', isActive: true, lastCheckedAt: '2026-11-12T10:00:00.000Z' }]);
  if (url.endsWith(`/outlets/${a}`)) return json(alpha);
  return json({}, 404);
}
let fetcher: ReturnType<typeof vi.fn>;
beforeEach(() => { navigation.query = ''; navigation.replace.mockReset(); fetcher = vi.fn(defaultFetch); vi.stubGlobal('fetch', fetcher); });

describe('Media Atlas reader', () => {
  it('opens public countries without writes or credentials and always offers Noticias', async () => {
    render(<MediaAtlasReader />);expect(await screen.findByRole('link', { name: 'España' })).toHaveAttribute('href', '/medios?pais=ES');
    expect(screen.getByRole('link', { name: 'Noticias' })).toHaveAttribute('href', '/');
    for (const [url, options] of fetcher.mock.calls) { expect(url).toMatch(/^\/api\/media-atlas\//);expect(options.method).toBe('GET');expect(options.credentials).toBe('omit'); }
    expect(screen.queryByRole('button', { name: /analizar|sincronizar|crear/i })).not.toBeInTheDocument();expect(screen.getByText(/no del cuerpo completo/)).toBeInTheDocument();
  });
  it('deep linked search ignores accents and retains context in detail links', async () => {
    navigation.query = `pais=ES&q=agora&orden=analizados&a=${a}&b=${b}`;render(<MediaAtlasReader />);
    const link = await screen.findByRole('link', { name: 'Ágora' });const href = new URL(link.getAttribute('href')!, 'http://localhost');
    expect(href.pathname).toBe(`/medios/${a}`);for (const [key,value] of [['q','agora'],['a',a],['b',b],['orden','analizados']]) expect(href.searchParams.get(key)).toBe(value);
    expect(screen.queryByRole('link', { name: 'Boletín' })).not.toBeInTheDocument();
  });
  it('accumulates quick filter and comparison changes before navigation commits', async () => {
    navigation.query = 'pais=ES';window.history.replaceState(null, '', '/medios?pais=ES');
    render(<MediaAtlasReader />);await screen.findByRole('link', { name: '\u00c1gora' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Ordenar por' }), { target: { value: 'analizados' } });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar medio' }), { target: { value: 'boletin' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Primer medio' }), { target: { value: a } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Segundo medio' }), { target: { value: b } });
    const params = new URLSearchParams(window.location.search);
    expect(Object.fromEntries(params)).toEqual({ pais: 'ES', q: 'boletin', orden: 'analizados', a, b });
    expect(navigation.replace).not.toHaveBeenCalled();
  });
  it('keeps one comparison profile working when the other fails', async () => {
    navigation.query = `pais=ES&a=${a}&b=${b}`;fetcher.mockImplementation((url: string) => url.endsWith(`/outlets/${b}/bias-profile`) ? json({}, 503) : defaultFetch(url));render(<MediaAtlasReader />);
    expect(await screen.findByText('Perfil de Boletín no disponible.')).toBeInTheDocument();expect(within(screen.getByRole('region', { name: 'Perfil de Ágora' })).getByText('Perfil disponible')).toBeInTheDocument();
  });
  it('shows insufficient sample and unknown period rather than a consolidated label', async () => {
    navigation.query = `pais=ES&a=${a}&b=${b}`;render(<MediaAtlasReader />);const region = await screen.findByRole('region', { name: 'Perfil de Boletín' });
    expect(await within(region).findByText('Muestra insuficiente')).toBeInTheDocument();expect(within(region).getByText(/Mínimo requerido: 5/)).toBeInTheDocument();expect(within(region).queryByText(/Etiqueta dominante/)).not.toBeInTheDocument();expect(within(region).getByText(/Periodo de la muestra/)).toBeInTheDocument();
  });
  it('refuses comparison with itself without requesting profiles', async () => {
    navigation.query = `pais=ES&a=${a}&b=${a}`;render(<MediaAtlasReader />);await screen.findByText('Elige dos medios distintos para comparar.');expect(fetcher.mock.calls.some(([url]) => url.includes('bias-profile'))).toBe(false);
  });
  it('detail back link maps country database ID to code and retains selections', async () => {
    navigation.query = `q=agora&orden=analizados&a=${a}&b=${b}`;render(<MediaAtlasReader outletId={a} />);const back = await screen.findByRole('link', { name: 'Volver al catálogo de España' });
    const href = new URL(back.getAttribute('href')!, 'http://localhost');expect(href.pathname).toBe('/medios');expect(href.searchParams.get('pais')).toBe('ES');expect(href.searchParams.get('q')).toBe('agora');expect(href.searchParams.get('b')).toBe(b);expect(await screen.findByText(/Última comprobación RSS:.*UTC/)).toBeInTheDocument();
  });
  it('RSS remains visible when profile fails and external site link is isolated', async () => {
    fetcher.mockImplementation((url: string) => url.includes('bias-profile') ? json({}, 503) : defaultFetch(url));render(<MediaAtlasReader outletId={a} />);await screen.findByText('Perfil de Ágora no disponible.');expect(screen.getByText('https://agora.example/rss')).toBeInTheDocument();expect(screen.getByRole('link', { name: /Visitar sitio original/ })).toHaveAttribute('rel', 'noopener noreferrer');
  });
  it('profile remains visible when RSS fails', async () => {
    fetcher.mockImplementation((url: string) => url.endsWith('/feeds') ? json({}, 503) : defaultFetch(url));render(<MediaAtlasReader outletId={a} />);await screen.findByText(/Las fuentes RSS no están disponibles/);expect(await screen.findByText('Perfil disponible')).toBeInTheDocument();
  });
  it('detail works despite country catalog failure and unsafe website is never linked', async () => {
    fetcher.mockImplementation((url: string) => url.endsWith('/countries') ? json({}, 503) : url.endsWith(`/outlets/${a}`) ? json({ ...alpha, websiteUrl: 'javascript:alert(1)' }) : defaultFetch(url));render(<MediaAtlasReader outletId={a} />);await screen.findByRole('heading', { name: 'Ágora', level: 2 });expect(screen.getByRole('link', { name: 'Noticias' })).toBeInTheDocument();expect(screen.queryByRole('link', { name: /Visitar sitio original/ })).not.toBeInTheDocument();
  });
  it('canonicalizes uppercase detail UUIDs before making API requests', async () => {
    const lower = 'abcdef12-abcd-4abc-8abc-abcdef123456';fetcher.mockImplementation((url: string) => url.endsWith(`/outlets/${lower}`) ? json({ ...alpha, id: lower }) : defaultFetch(url));render(<MediaAtlasReader outletId={lower.toUpperCase()} />);await screen.findByRole('heading', { name: 'Ágora', level: 2 });expect(fetcher.mock.calls.some(([url]) => url.includes(lower.toUpperCase()))).toBe(false);
  });
  it('invalid detail IDs never reach outlet endpoints', async () => {
    render(<MediaAtlasReader outletId="..%2Fadmin" />);expect(screen.getByText('Medio no encontrado')).toBeInTheDocument();await waitFor(() => expect(screen.queryByText('Cargando países…')).not.toBeInTheDocument());expect(fetcher.mock.calls.some(([url]) => url.includes('/outlets/'))).toBe(false);
  });
  it('retries catalog with a GET without showing provider error details', async () => {
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'private-service-detail' }), { status: 503 }));render(<MediaAtlasReader />);await screen.findByRole('alert');expect(screen.queryByText('private-service-detail')).not.toBeInTheDocument();fireEvent.click(screen.getByRole('button', { name: 'Volver a intentar' }));expect(await screen.findByRole('link', { name: 'España' })).toBeInTheDocument();expect(fetcher.mock.calls.every(([, options]) => options.method === 'GET')).toBe(true);
  });
  it('responds to browser URL changes without stale filter state', async () => {
    navigation.query = 'pais=ES&q=agora';const view = render(<MediaAtlasReader />);await screen.findByRole('link', { name: 'Ágora' });navigation.query = 'pais=ES&q=boletin';view.rerender(<MediaAtlasReader />);expect(await screen.findByRole('link', { name: 'Boletín' })).toBeInTheDocument();expect(screen.queryByRole('link', { name: 'Ágora' })).not.toBeInTheDocument();
  });
  it('distinguishes no search results from an empty country catalog', async () => {
    navigation.query = 'pais=ES&q=missing';const view = render(<MediaAtlasReader />);await screen.findByText('No hay medios que coincidan con la búsqueda.');view.unmount();fetcher.mockImplementation((url: string) => url.endsWith('/outlets') ? json([]) : defaultFetch(url));render(<MediaAtlasReader />);expect(await screen.findByText('No hay medios registrados en este país.')).toBeInTheDocument();
  });
});

describe('reader URL boundary', () => {
  it('discards return URLs, invalid IDs and country codes', () => {
    const context = mediaContext(new URLSearchParams('pais=https://bad.test&a=../admin&b=x&orden=unknown&returnTo=https://bad.test&q=word'));expect(context).toEqual({ pais: '', a: '', b: '', orden: 'nombre', q: 'word' });expect(mediaHref('/medios', context)).toBe('/medios?q=word');
  });
  it('canonicalizes uppercase comparison UUIDs', () => { const id = 'ABCDEF12-ABCD-4ABC-8ABC-ABCDEF123456';const context = mediaContext(new URLSearchParams(`a=${id}&b=${id}`));expect(context.a).toBe(id.toLowerCase());expect(context.b).toBe(id.toLowerCase()); });
  it('allows only credential-free HTTP websites', () => {
    for (const value of ['javascript:alert(1)', 'data:text/html,x', '//example.test', 'https://user:pass@example.test']) expect(safeMediaWebsite(value)).toBeNull();expect(safeMediaWebsite('https://example.test')).toBe('https://example.test/');
  });
});


describe('observed sample dates', () => {
  const complete = { scope: 'all_completed_labeled_political_articles', publicationFrom: '2026-11-01T12:00:00.000Z', publicationTo: '2026-11-07T12:00:00.000Z', publicationDatedCount: 7, lastAnalyzedAt: '2026-11-09T12:00:00.000Z', analysisDatedCount: 7 };
  function withSample(sample: unknown) { fetcher.mockImplementation((url: string) => url.endsWith(`/outlets/${a}/bias-profile`) ? json({ ...profile(a), sample }) : defaultFetch(url)); }
  it('shows observed dates and coverage independently of RSS', async () => {
    withSample(complete);render(<MediaAtlasReader outletId={a} />);const region = await screen.findByRole('region', { name: 'Fechas de la muestra' });
    expect(within(region).getByText('Muestra histórica acumulada')).toBeInTheDocument();
    expect(within(region).getByText(/Publicaciones con fecha conocida:/)).toHaveTextContent('1/11/2026, 12:00:00 UTC a 7/11/2026, 12:00:00 UTC');
    expect(within(region).getByText(/Última fecha de análisis conocida:/)).toHaveTextContent('9/11/2026, 12:00:00 UTC');
    expect(region.querySelector('time[datetime="2026-11-09T12:00:00.000Z"]')).not.toBeNull();
    expect(within(region).getByText('Fechas de publicación conocidas: 7 de 7.')).toBeInTheDocument();expect(within(region).getByText('Fechas de análisis conocidas: 7 de 7.')).toBeInTheDocument();
    expect(await screen.findByText(/Última comprobación RSS:/)).toHaveTextContent('12/11/2026');expect(region).not.toHaveTextContent('12/11/2026');expect(within(region).queryByText(/incompletas/)).not.toBeInTheDocument();
  });
  it('identifies partial dates without extending the observed interval to undated records', async () => {
    withSample({ ...complete, publicationDatedCount: 3, analysisDatedCount: 5 });render(<MediaAtlasReader outletId={a} />);const region = await screen.findByRole('region', { name: 'Fechas de la muestra' });
    expect(within(region).getByText('Fechas de publicación conocidas: 3 de 7.')).toBeInTheDocument();expect(within(region).getByText('Fechas de análisis conocidas: 5 de 7.')).toBeInTheDocument();
    expect(within(region).getByText(/Fechas de publicación incompletas/)).toBeInTheDocument();expect(within(region).getByText(/Fechas de análisis incompletas/)).toBeInTheDocument();
  });
  it('shows missing dates without substituting RSS or current time', async () => {
    withSample({ ...complete, publicationFrom: null, publicationTo: null, lastAnalyzedAt: null, publicationDatedCount: 0, analysisDatedCount: 0 });render(<MediaAtlasReader outletId={a} />);const region = await screen.findByRole('region', { name: 'Fechas de la muestra' });
    expect(within(region).getByText('Publicaciones con fecha conocida: Periodo no disponible.')).toBeInTheDocument();expect(within(region).getByText('Última fecha de análisis conocida: No disponible.')).toBeInTheDocument();expect(region.querySelectorAll('time')).toHaveLength(0);
  });
  it.each([undefined, null])('keeps legacy sample %s explicitly unknown', async (sample) => {
    withSample(sample);render(<MediaAtlasReader outletId={a} />);expect(await screen.findByText(/Periodo de la muestra y fecha del último análisis no disponibles/)).toBeInTheDocument();expect(screen.queryByText('Muestra histórica acumulada')).not.toBeInTheDocument();
  });
  it('does not render malformed dates as a usable period', async () => {
    withSample({ ...complete, publicationFrom: 'invalid-date', publicationTo: 'invalid-date', lastAnalyzedAt: 'invalid-date' });render(<MediaAtlasReader outletId={a} />);const region = await screen.findByRole('region', { name: 'Fechas de la muestra' });
    expect(region).not.toHaveTextContent('Invalid Date');expect(region.querySelectorAll('time')).toHaveLength(0);expect(region).toHaveTextContent('Periodo no disponible');expect(region).toHaveTextContent('Última fecha de análisis conocida: No disponible');
  });
  it('displays future registered dates without a freshness verdict', async () => {
    withSample({ ...complete, publicationFrom: '2099-01-01T12:00:00.000Z', publicationTo: '2099-01-02T12:00:00.000Z', lastAnalyzedAt: '2099-01-03T12:00:00.000Z' });render(<MediaAtlasReader outletId={a} />);const region = await screen.findByRole('region', { name: 'Fechas de la muestra' });
    expect(region).toHaveTextContent('2099');expect(within(region).getByText(/No se calcula una caducidad automática/)).toBeInTheDocument();expect(region).not.toHaveTextContent(/actualizado|caducado|reciente|vigente/i);
  });
  it('explains unequal comparison periods and the sample minimum limitation', async () => {
    navigation.query = `pais=ES&a=${a}&b=${b}`;withSample(complete);render(<MediaAtlasReader />);expect(await screen.findByText(/Los periodos de los medios pueden diferir/)).toBeInTheDocument();expect(screen.getByText(/no una garantía estadística de representatividad/)).toBeInTheDocument();
    expect(within(await screen.findByRole('region', { name: 'Perfil de Boletín' })).getByText(/Mínimo requerido: 5/)).toBeInTheDocument();
  });
});
