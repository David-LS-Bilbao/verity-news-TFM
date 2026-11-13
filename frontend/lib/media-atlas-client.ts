import type { MediaBiasProfile, MediaCountry, MediaFeed, MediaOutlet } from './media-atlas.types';

export const MEDIA_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export interface MediaContext { pais: string; q: string; orden: 'nombre' | 'analizados'; a: string; b: string }
export function mediaContext(params: Pick<URLSearchParams, 'get'>): MediaContext {
  const country = params.get('pais') ?? '';
  return { pais: /^[A-Za-z]{2}$/.test(country) ? country.toUpperCase() : '', q: (params.get('q') ?? '').slice(0, 100),
    orden: params.get('orden') === 'analizados' ? 'analizados' : 'nombre',
    a: MEDIA_ID.test(params.get('a') ?? '') ? params.get('a')!.toLowerCase() : '', b: MEDIA_ID.test(params.get('b') ?? '') ? params.get('b')!.toLowerCase() : '' };
}
export function mediaHref(path: string, context: MediaContext): string {
  const params = new URLSearchParams();
  for (const key of ['pais', 'q', 'orden', 'a', 'b'] as const) if (context[key] && !(key === 'orden' && context[key] === 'nombre')) params.set(key, context[key]);
  return path + (params.size ? `?${params}` : '');
}
export function safeMediaWebsite(value: string | null): string | null {
  if (!value) return null;
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : null; } catch { return null; }
}
export async function mediaRead<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api/media-atlas${path}`, { method: 'GET', credentials: 'omit', cache: 'no-store', signal });
  if (!response.ok) throw new Error(response.status === 404 ? 'No encontrado' : 'No disponible');
  return response.json() as Promise<T>;
}
export const readCountries = (signal?: AbortSignal) => mediaRead<MediaCountry[]>('/countries', signal);
export const readOutlets = (country: string, signal?: AbortSignal) => mediaRead<MediaOutlet[]>(`/countries/${encodeURIComponent(country)}/outlets`, signal);
export const readOutlet = (id: string, signal?: AbortSignal) => mediaRead<MediaOutlet>(`/outlets/${encodeURIComponent(id)}`, signal);
export const readProfile = (id: string, signal?: AbortSignal) => mediaRead<MediaBiasProfile>(`/outlets/${encodeURIComponent(id)}/bias-profile`, signal);
export const readFeeds = (id: string, signal?: AbortSignal) => mediaRead<MediaFeed[]>(`/outlets/${encodeURIComponent(id)}/feeds`, signal);
