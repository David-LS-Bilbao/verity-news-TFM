"use client";

import { useEffect, useState } from 'react';
import { RssLookup, rssKey } from '@/components/rss-lookup';
import { useAuth } from '@/context/AuthContext';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { MEDIA_ID, mediaContext, mediaHref, mediaRead, safeMediaWebsite, type MediaContext } from '@/lib/media-atlas-client';
import type { IdeologyLabel, MediaBiasProfile, MediaBiasSample, MediaCountry, MediaFeed, MediaOutlet } from '@/lib/media-atlas.types';

const panel = 'rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900';
const control = 'rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100';
const labels: Record<IdeologyLabel, string> = { LEFT: 'Izquierda', CENTER_LEFT: 'Centro-izquierda', CENTER: 'Centro', CENTER_RIGHT: 'Centro-derecha', RIGHT: 'Derecha', UNCLEAR: 'Incierto' };

function useMediaResource<T>(endpoint: string | null) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ endpoint: string | null; attempt: number; data: T | null; error: string | null; loading: boolean }>({ endpoint: null, attempt: -1, data: null, error: null, loading: false });
  useEffect(() => {
    if (!endpoint) return;
    const controller = new AbortController();
    mediaRead<T>(endpoint, controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ endpoint, attempt, data, error: null, loading: false });
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setState({ endpoint, attempt, data: null, error: error instanceof Error && error.message === 'No encontrado' ? 'No encontrado' : 'No disponible', loading: false });
    });
    return () => controller.abort();
  }, [endpoint, attempt]);
  const current = endpoint === state.endpoint && attempt === state.attempt ? state : { data: null, error: null, loading: !!endpoint };
  return { ...current, retry: () => setAttempt(value => value + 1) };
}

function ReadError({ title, retry }: { title: string; retry: () => void }) {
  return <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950 dark:bg-amber-950 dark:text-amber-100">
    <p>{title}</p><button type="button" onClick={retry} className="mt-2 font-medium underline">Volver a intentar</button>
  </div>;
}

function observedDate(value: string | null): { iso: string; label: string } | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return { iso: date.toISOString(), label: date.toLocaleString('es-ES', { timeZone: 'UTC' }) + ' UTC' };
}

function SamplePeriod({ sample, total }: { sample?: MediaBiasSample | null; total: number }) {
  if (!sample || sample.scope !== 'all_completed_labeled_political_articles') {
    return <p className="mt-4 text-xs text-zinc-500 dark:text-zinc-400">Periodo de la muestra y fecha del último análisis no disponibles en este perfil. No se infiere su vigencia.</p>;
  }
  const from = observedDate(sample.publicationFrom), to = observedDate(sample.publicationTo), last = observedDate(sample.lastAnalyzedAt);
  return <section aria-label="Fechas de la muestra" className="mt-4 space-y-2 border-t border-zinc-200 pt-4 text-sm dark:border-zinc-800">
    <h4 className="font-medium">Muestra histórica acumulada</h4>
    <p className="text-xs text-zinc-600 dark:text-zinc-400">Incluye todos los análisis políticos completados con etiqueta, sin seleccionar una ventana temporal.</p>
    <p>Publicaciones con fecha conocida: {from && to ? <><time dateTime={from.iso}>{from.label}</time> a <time dateTime={to.iso}>{to.label}</time></> : 'Periodo no disponible'}.</p>
    <p>Fechas de publicación conocidas: {sample.publicationDatedCount} de {total}.</p>
    {total > 0 && (sample.publicationDatedCount < total || !from || !to) && <p className="text-amber-800 dark:text-amber-300">Fechas de publicación incompletas; el periodo mostrado solo cubre los registros con fecha conocida.</p>}
    <p>Última fecha de análisis conocida: {last ? <time dateTime={last.iso}>{last.label}</time> : 'No disponible'}.</p>
    <p>Fechas de análisis conocidas: {sample.analysisDatedCount} de {total}.</p>
    {total > 0 && (sample.analysisDatedCount < total || !last) && <p className="text-amber-800 dark:text-amber-300">Fechas de análisis incompletas; la última fecha conocida puede no corresponder a toda la muestra.</p>}
    {total === 0 && <p>No hay análisis completados con etiqueta para fechar esta muestra.</p>}
    <p className="text-xs text-zinc-500 dark:text-zinc-400">Las fechas registradas no acreditan vigencia. No se calcula una caducidad automática.</p>
  </section>;
}

function ProfilePanel({ id, name }: { id: string; name: string }) {
  const profile = useMediaResource<MediaBiasProfile>(`/outlets/${id}/bias-profile`);
  return <section aria-label={`Perfil de ${name}`} className={panel}>
    <h3 className="text-lg font-semibold">{name}</h3>
    {profile.loading && <p role="status">Cargando perfil…</p>}
    {profile.error && <ReadError title={`Perfil de ${name} no disponible.`} retry={profile.retry} />}
    {profile.data && <>
      <p className="mt-2 font-medium">{profile.data.status === 'INSUFFICIENT_DATA' ? 'Muestra insuficiente' : 'Perfil disponible'}</p>
      <p className="mt-1 text-sm">{profile.data.totalCompletedAnalyses} análisis completados de {profile.data.totalPoliticalArticles} artículos políticos. Mínimo requerido: {profile.data.minimumSampleRequired}.</p>
      {profile.data.status === 'INSUFFICIENT_DATA' ? <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">Todavía no hay muestra suficiente para consolidar una etiqueta dominante.</p> :
        <p className="mt-2">Etiqueta dominante: {profile.data.dominantLabel ? labels[profile.data.dominantLabel] : 'Sin dominancia clara'}</p>}
      <dl className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
        {(Object.keys(labels) as IdeologyLabel[]).map(label => <div key={label} className="rounded-lg bg-zinc-50 p-2 dark:bg-zinc-800"><dt>{labels[label]}</dt><dd>{profile.data!.distribution[label]} artículos</dd></div>)}
      </dl>
      <SamplePeriod sample={profile.data.sample} total={profile.data.totalCompletedAnalyses} />
    </>}
  </section>;
}

function Methodology() {
  return <aside aria-label="Cómo interpretar los perfiles" className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-100">
    <h2 className="font-semibold">Cómo interpretar los perfiles</h2>
    <p className="mt-1">Son estimaciones de IA sobre una muestra de artículos políticos, a partir de título, URL y fecha; no del cuerpo completo de los artículos. No representan una valoración definitiva del medio.</p>
    <p className="mt-1">El mínimo de muestra es una regla del producto, no una garantía estadística de representatividad.</p>
    <p className="mt-1">Consultar esta sección no inicia análisis ni sincronizaciones. La fecha de sincronización RSS no indica la antigüedad de los análisis.</p>
  </aside>;
}

function Directory({ context, countries }: { context: MediaContext; countries: MediaCountry[] }) {
  const { user } = useAuth();
  const outlets = useMediaResource<MediaOutlet[]>(context.pais ? `/countries/${context.pais}/outlets` : null);
  function update(changes: Partial<MediaContext>) {
    // History changes synchronously; consecutive controls must merge the latest URL,
    // even before Next has committed the previous search-parameter render.
    const latest = mediaContext(new URLSearchParams(window.location.search));
    window.history.replaceState(null, '', mediaHref('/medios', { ...latest, ...changes }));
  }
  const country = countries.find(country => country.code.toUpperCase() === context.pais);
  const allOutlets = outlets.data ?? [];
  const normalized = rssKey(context.q);
  const visible = allOutlets.filter(outlet => rssKey(outlet.name).includes(normalized)).sort((a, b) =>
    (context.orden === 'analizados' ? (b.biasSummary?.totalCompletedAnalyses ?? 0) - (a.biasSummary?.totalCompletedAnalyses ?? 0) : 0) || a.name.localeCompare(b.name, 'es'));
  const first = allOutlets.find(outlet => outlet.id === context.a);
  const second = allOutlets.find(outlet => outlet.id === context.b);
  return <div className="space-y-6">
    {user && <RssLookup key={user.uid} label={context.pais ? 'Buscar medio' : 'Buscar RSS por nombre de medio'}
      query={context.q} onChange={q => update({ q })}
      hint="Escribe para filtrar los perfiles del país seleccionado. Buscar RSS consulta el directorio de todos los países, incluso para medios sin perfil en MBA." />}
    <section aria-label="Países">
      <label htmlFor="media-country" className="block text-sm font-medium">País</label>
      <select id="media-country" value={context.pais} onChange={event => update({ pais: event.target.value, a: '', b: '' })} className={`${control} mt-2 w-full sm:max-w-sm`}>
        <option value="">Selecciona un país</option>
        {countries.map(country => <option value={country.code.toUpperCase()} key={country.id}>{country.name}</option>)}
      </select>
      {!context.pais && <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{countries.map(country => <li key={country.id}>
        <Link href={mediaHref('/medios', { ...context, pais: country.code.toUpperCase(), a: '', b: '' })} className={`${panel} block font-medium hover:border-blue-500`}>{country.name}</Link>
      </li>)}</ul>}
    </section>
    {context.pais && <section aria-labelledby="media-directory-heading" className="space-y-4">
      <h2 id="media-directory-heading" className="text-xl font-semibold">Medios de {country?.name ?? context.pais}</h2>
      <div className="flex flex-col gap-3 sm:flex-row">
        {!user && <label className="flex flex-1 flex-col gap-1 text-sm">Buscar medio<input type="search" maxLength={100} value={context.q} onChange={event => update({ q: event.target.value })} className={control} /></label>}
        <label className="flex flex-col gap-1 text-sm">Ordenar por<select value={context.orden} onChange={event => update({ orden: event.target.value === 'analizados' ? 'analizados' : 'nombre' })} className={control}><option value="nombre">Nombre</option><option value="analizados">Análisis completados</option></select></label>
      </div>
      {outlets.loading && <p role="status">Cargando medios…</p>}
      {outlets.error && <ReadError title="El catálogo de medios no está disponible. Las noticias de Verity siguen accesibles." retry={outlets.retry} />}
      {outlets.data && !allOutlets.length && <p>No hay medios registrados en este país.</p>}
      {outlets.data && !!allOutlets.length && !visible.length && <p>No hay medios que coincidan con la búsqueda.</p>}
      <ul className="grid gap-4 md:grid-cols-2">{visible.map(outlet => <li key={outlet.id} className={panel}>
        <Link href={mediaHref(`/medios/${outlet.id}`, context)} className="text-lg font-semibold text-blue-700 underline-offset-4 hover:underline dark:text-blue-300">{outlet.name}</Link>
        <p className="mt-2 text-sm">{outlet.biasSummary ? `${outlet.biasSummary.totalCompletedAnalyses} análisis completados` : 'Muestra no disponible'}</p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{outlet.biasSummary?.status === 'INSUFFICIENT_DATA' ? 'Muestra insuficiente' : outlet.biasSummary?.dominantLabel ? labels[outlet.biasSummary.dominantLabel] : 'Sin etiqueta dominante disponible'}</p>
      </li>)}</ul>
      {!!allOutlets.length && <section aria-labelledby="media-comparison-heading" className="space-y-4">
        <h2 id="media-comparison-heading" className="text-xl font-semibold">Comparar dos medios</h2>
        <div className="grid gap-3 sm:grid-cols-2">{(['a', 'b'] as const).map((key, index) => <label className="flex flex-col gap-1 text-sm" key={key}>{index === 0 ? 'Primer medio' : 'Segundo medio'}
          <select value={context[key]} onChange={event => update({ [key]: event.target.value })} className={control}><option value="">Selecciona un medio</option>{allOutlets.map(outlet => <option key={outlet.id} value={outlet.id}>{outlet.name}</option>)}</select>
        </label>)}</div>
        {context.a && context.b && context.a === context.b && <p role="alert">Elige dos medios distintos para comparar.</p>}
        {((context.a && !first) || (context.b && !second)) && <p role="status">Algún medio seleccionado no pertenece a este catálogo. Vuelve a seleccionarlo.</p>}
        {first && second && first.id !== second.id && <>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">Los periodos de los medios pueden diferir. Compara las fechas y tamaños de muestra antes de interpretar sus etiquetas.</p>
          <div className="grid items-start gap-4 lg:grid-cols-2"><ProfilePanel id={first.id} name={first.name} /><ProfilePanel id={second.id} name={second.name} /></div>
        </>}
      </section>}
    </section>}
  </div>;
}

function OutletDetail({ id, context, countries }: { id: string; context: MediaContext; countries: MediaCountry[] }) {
  const canonicalId = id.toLowerCase();
  const valid = MEDIA_ID.test(canonicalId);
  const outlet = useMediaResource<MediaOutlet>(valid ? `/outlets/${canonicalId}` : null);
  const feeds = useMediaResource<MediaFeed[]>(valid ? `/outlets/${canonicalId}/feeds` : null);
  const country = countries.find(country => country.id === outlet.data?.countryId);
  const back = mediaHref('/medios', { ...context, pais: context.pais || country?.code.toUpperCase() || '' });
  const website = safeMediaWebsite(outlet.data?.websiteUrl ?? null);
  return <div className="space-y-5">
    <Link href={back} className="text-sm text-blue-700 underline dark:text-blue-300">Volver al catálogo{country ? ` de ${country.name}` : ''}</Link>
    {!valid && <h2 className="text-xl font-semibold">Medio no encontrado</h2>}
    {outlet.loading && <p role="status">Cargando medio…</p>}
    {outlet.error === 'No encontrado' && <h2 className="text-xl font-semibold">Medio no encontrado</h2>}
    {outlet.error && outlet.error !== 'No encontrado' && <ReadError title="No se pudo cargar este medio." retry={outlet.retry} />}
    {outlet.data && <>
      <div><h2 className="text-2xl font-semibold">{outlet.data.name}</h2>{website && <a href={website} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm text-blue-700 underline dark:text-blue-300">Visitar sitio original <span className="sr-only">(se abre en otra pestaña)</span></a>}</div>
      <ProfilePanel id={canonicalId} name={outlet.data.name} />
      <section aria-labelledby="media-feeds-heading" className={panel}>
        <h2 id="media-feeds-heading" className="text-lg font-semibold">Fuentes RSS</h2>
        {feeds.loading && <p role="status">Cargando fuentes…</p>}
        {feeds.error && <ReadError title="Las fuentes RSS no están disponibles. El perfil puede consultarse por separado." retry={feeds.retry} />}
        {feeds.data && !feeds.data.length && <p className="mt-2">No hay fuentes RSS registradas.</p>}
        <ul className="mt-3 space-y-3">{feeds.data?.map(feed => <li key={feed.id} className="border-b border-zinc-200 pb-3 last:border-0 dark:border-zinc-800">
          <p className="break-all text-sm">{feed.url}</p><p className="mt-1 text-sm">{feed.isActive ? 'Activa' : 'Deshabilitada'}{feed.category ? ` · ${feed.category}` : ''}</p>
          <p className="text-xs text-zinc-500">Última comprobación RSS: {feed.lastCheckedAt && !Number.isNaN(Date.parse(feed.lastCheckedAt)) ? new Date(feed.lastCheckedAt).toLocaleString('es-ES', { timeZone: 'UTC' }) + ' UTC' : 'No disponible'}</p>
        </li>)}</ul>
      </section>
    </>}
  </div>;
}

export function MediaAtlasReader({ outletId }: { outletId?: string }) {
  const searchParams = useSearchParams();
  const context = mediaContext(searchParams);
  const countries = useMediaResource<MediaCountry[]>('/countries');
  return <main className="mx-auto min-h-screen max-w-6xl space-y-6 px-4 py-6 text-zinc-900 sm:px-6 dark:text-zinc-100">
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-zinc-800">
      <div><p className="text-sm font-medium text-zinc-500">Verity · Media Bias Atlas</p><h1 className="mt-1 text-3xl font-bold tracking-tight">Medios</h1></div>
      <nav aria-label="Navegación de medios" className="flex gap-4 text-sm"><Link href="/" className="font-medium text-blue-700 underline dark:text-blue-300">Noticias</Link><Link href="/medios" className="font-medium">Países y medios</Link></nav>
    </header>
    <Methodology />
    {countries.loading && <p role="status">Cargando países…</p>}
    {countries.error && <ReadError title="El catálogo de países no está disponible. Puedes volver a Noticias." retry={countries.retry} />}
    {countries.data && !countries.data.length && <p>No hay países registrados.</p>}
    {outletId ? <OutletDetail id={outletId} context={context} countries={countries.data ?? []} /> : countries.data && <Directory context={context} countries={countries.data} />}
  </main>;
}
