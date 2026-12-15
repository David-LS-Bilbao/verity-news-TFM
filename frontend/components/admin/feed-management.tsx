'use client';

import { useState } from 'react';
import { useAdminAuthority } from '@/hooks/useAdminAuthority';
import { useAdminRead } from '@/hooks/useAdminRead';
import { useFeedMutation } from '@/hooks/useFeedMutation';
import { ADMIN_OPERATION_LABELS, type AdminCapability } from '@/lib/admin/access-types';
import { feedResource, type FeedDomain, type FeedManagementData, type FeedManagementRequest, type FeedOperation } from '@/lib/admin/feed-management';
import { useAdminArea, useAdminDashboard } from './admin-context';
import { RssLookup, rssKey, sectionName, useRssResults } from '@/components/rss-lookup';
import { FeedEditor } from './feed-editor';

const card = 'min-w-0 space-y-2 rounded-xl border border-zinc-200 bg-white p-4 [overflow-wrap:anywhere] dark:border-zinc-700 dark:bg-zinc-900';
const button = 'min-h-11 rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800';
const input = 'mt-1 block min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 dark:border-zinc-700 dark:bg-zinc-900';
const tabs = { feeds: 'Fuentes RSS', outlets: 'Medios', history: 'Historial de ingesta', audit: 'Auditoría' };
const pageSize = 12;
const unavailable = 'Sin datos';
const status = (value: string) => Object.hasOwn(ADMIN_OPERATION_LABELS, value) ? ADMIN_OPERATION_LABELS[value as keyof typeof ADMIN_OPERATION_LABELS] : value;
const categoryName = (value: string | null) => value === 'espana' ? 'Nacional' : value ?? 'Sin categoría';
const time = new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Europe/Madrid' });
const date = (value: string | null) => value && Number.isFinite(Date.parse(value)) ? time.format(new Date(value)) : unavailable;

export function FeedManagement({ domain }: { domain: FeedDomain }) {
  const { allowed, uid } = useAdminArea();
  const dashboard = useAdminDashboard();
  const read = useAdminRead<FeedManagementData>(feedResource(domain));
  const permission = useAdminAuthority();
  const mutation = useFeedMutation(domain);
  const [editor, setEditor] = useState<FeedManagementRequest | null>(null);
  const [result, setResult] = useState<FeedOperation | null>(null);
  const [tab, setTab] = useState<keyof typeof tabs>('feeds');
  const [page, setPage] = useState(0);
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  // Keep suggestions while reloading the saved outlet, so the feed can be prepared next.
  const rss = useRssResults();
  const mba = domain === 'mba';
  const authority = permission.data?.data;
  const permits = (cap: AdminCapability) => allowed && !!uid && authority?.uid === uid && authority.writesAvailable === true &&
    (authority.owner === true || Array.isArray(authority.capabilities) && authority.capabilities.includes(cap));
  const write = permits(mba ? 'mba.write' : 'sources.write');
  const sync = permits('sources.sync');
  const data = read.data?.data;

  function refresh() {
    read.reload();
    permission.reload();
    dashboard.reload();
  }
  function edit(request: FeedManagementRequest) {
    mutation.clearError();
    setResult(null);
    setEditor(request);
  }
  async function confirm(request: FeedManagementRequest) {
    if (!(request.action === 'sync' ? sync : write)) return;
    const outcome = await mutation.submit(request);
    if (!outcome) return;
    setEditor(null);
    setResult(outcome);
    refresh();
  }

  if (!allowed || !uid) return null;
  if (!data || !read.data) return <>
    {result && <Result value={result} />}
    {read.loading ? <p role="status">Consultando el catálogo…</p> :
      <div className={card}><p role="alert">{read.error ?? 'Catálogo no disponible.'}</p>
        <button type="button" className={button} onClick={refresh}>Volver a consultar</button></div>}
  </>;

  const outlets = data.outlets ?? [];
  const names = new Map(outlets.map(row => [row.id, row.name]));
  const feedName = (feed: FeedManagementData['feeds'][number]) => feed.name ?? names.get(feed.outletId ?? '') ?? 'Medio sin identificar';
  const sources = new Map(data.feeds.map(feed => [feed.id, feed]));
  const categories = data.categories ?? [...new Set(data.feeds.flatMap(feed => feed.category ? [feed.category] : []))].sort();
  const matches = (text: string) => rssKey(text).includes(rssKey(query));
  const feeds = data.feeds.filter(feed => (!category || feed.category === category) && matches(feedName(feed) + ' ' + feed.url));
  const countries = new Map(data.countries?.map(row => [row.id, row.name]));
  const media = outlets.filter(row => matches([row.name, countries.get(row.countryId), row.websiteUrl].join(' ')));
  const history = data.history.filter(row => {
    const feed = sources.get(row.feedId);
    return matches([row.feedId, row.id, row.runId, row.operationId, feed && feedName(feed), feed?.url].join(' '));
  });
  const audit = data.audit.filter(row => matches([row.id, row.actorUid, row.target, row.action, row.reason].join(' ')));
  const count = { feeds, outlets: media, history, audit }[tab].length;
  const last = Math.max(0, Math.ceil(count / pageSize) - 1);
  const start = Math.min(page, last) * pageSize;
  const end = start + pageSize;
  const canAdd = write && (tab === 'outlets' ? !!data.countries?.length : tab === 'feeds' && (mba ? !!outlets.length : !!categories.length));

  return <section aria-label={mba ? 'Gestión de MBA' : 'Gestión RSS'} className="min-w-0 space-y-4 text-sm">
    {result && <Result value={result} />}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs text-zinc-600 dark:text-zinc-300">
        {mba ? 'MBA' : 'Verity'} · {date(read.data.meta.observedAt)} · Horario de Madrid
      </p>
      <button type="button" className={button} onClick={refresh}>Actualizar datos</button>
    </div>
    {read.data.meta.partial && <p role="status">Cobertura parcial. Solo se muestran los datos recibidos.</p>}
    {permission.error ? <p role="alert">No se han podido verificar los permisos de edición. Puedes consultar el catálogo.</p> :
      !permission.loading && !write && !sync && <p>Solo consulta. La edición y la sincronización requieren permisos vigentes.</p>}

    <div className="flex flex-wrap gap-2" role="group" aria-label="Vistas del catálogo">
      {(Object.keys(tabs) as (keyof typeof tabs)[]).filter(key => mba || key !== 'outlets').map(key =>
        <button key={key} type="button" aria-pressed={tab === key}
          className={button + ' aria-pressed:border-blue-600 aria-pressed:bg-blue-50 aria-pressed:text-blue-900 dark:aria-pressed:bg-blue-950 dark:aria-pressed:text-blue-100'}
          onClick={() => { rss.clear(); setTab(key); setQuery(''); setCategory(''); setPage(0); }}>{tabs[key]}</button>)}
    </div>
    {tab === 'outlets' && <p>La muestra reúne artículos políticos con análisis completado y etiqueta. Se necesitan al menos cinco para calcular el perfil. Las fechas son de publicación.</p>}
    {tab === 'feeds' && <p>{mba ? 'La sincronización importa noticias sin clasificarlas ni solicitar IA.' : 'Una misma dirección puede figurar en varias categorías. La edición afecta a la referencia seleccionada.'}</p>}
    {tab === 'feeds' && mba && !outlets.length && <p>Para añadir una fuente, primero crea un medio en la vista Medios.</p>}
    {tab === 'outlets' && !data.countries?.length && <p>No hay países disponibles para dar de alta un medio.</p>}
    {tab === 'history' && <p>Se muestran hasta los últimos {mba ? 50 : 100} intentos. El nombre, la categoría y la dirección corresponden al catálogo actual y pueden haber cambiado desde la descarga.</p>}
    {tab === 'history' && !mba && <p>Se revisan hasta 500 entradas por fuente. Las nuevas y repetidas son las que se guardan o actualizan después de seleccionar los titulares más recientes del lote.</p>}
    {tab === 'audit' && <p>Hasta las 50 últimas operaciones administrativas de este catálogo, con el motivo indicado por el operador.</p>}
    {tab === 'feeds' || tab === 'outlets' ? <RssLookup memory={rss} key={uid + tab} query={query}
      label={'Buscar en ' + tabs[tab].toLowerCase()} onChange={value => { setQuery(value); setPage(0); }}
      hint="Al escribir filtras esta lista. Pulsa Buscar RSS para consultar el directorio por nombre o dominio, en todas las categorías."
      extra={<>
      {tab === 'feeds' && <label className="min-w-0 flex-1 basis-52">Categoría
        <select className={input} aria-label="Filtrar catálogo por categoría" value={category} onChange={event => { setCategory(event.target.value); setPage(0); }}>
          <option value="">Todas las categorías</option>
          {categories.map(value => <option key={value} value={value}>{categoryName(value)}</option>)}
        </select></label>}
      {canAdd && <button type="button" className="min-h-11 rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white hover:bg-blue-800"
        onClick={() => edit(tab === 'outlets' ?
          { action: 'outlet', id: null, expectedVersion: null, reason: '', countryId: '', name: '', websiteUrl: null } :
          { action: 'feed', id: null, expectedVersion: null, reason: '', category: category || null, url: '', active: true, ...(mba ? { outletId: '' } : { name: '' }) })}>
        {tab === 'outlets' ? 'Añadir medio' : 'Añadir fuente'}
      </button>}
      </>}
      action={row => {
        const exists = data.feeds.find(feed => feed.url === row.url && (mba || !category || feed.category === category));
        if (exists) return <p className="text-xs">Ya registrada en {mba ? 'MBA' : 'Verity'} · {exists.active ? 'Activa' : 'En pausa'}</p>;
        if (!write) return null;
        const country = data.countries?.find(item => item.code === row.country);
        const possible = outlets.filter(item => rssKey(item.name) === rssKey(row.name) && (!row.country || country?.id === item.countryId));
        const matched = possible.length === 1 ? possible[0] : undefined;
        const chosen = category || categories.find(value => rssKey(sectionName(value)) === rssKey(sectionName(row.category)));
        return <div className="flex flex-wrap items-center gap-2">
          {mba && !possible.length && !!data.countries?.length && <button type="button" className={button}
            onClick={() => edit({ action: 'outlet', id: null, expectedVersion: null, reason: '', name: row.name,
              countryId: country?.id ?? '', websiteUrl: row.website ?? null })}>Crear medio</button>}
          {(!mba || !!outlets.length) && <button type="button" className={button}
            onClick={() => edit({ action: 'feed', id: null, expectedVersion: null, reason: '', active: true, url: row.url,
              ...(mba ? { outletId: matched?.id ?? '', category: sectionName(row.category) } : { name: row.name, category: chosen ?? null }) })}>
            {mba && !matched ? 'Elegir medio existente' : 'Usar este RSS'}
          </button>}
          {mba && !possible.length && <p className="text-xs">Si el medio es nuevo, guárdalo primero y después elige el RSS de esta lista.</p>}
        </div>;
      }} /> :
      <label className="block">Buscar en {tabs[tab].toLowerCase()}
        <input type="search" className={input} value={query} onChange={event => { setQuery(event.target.value); setPage(0); }} /></label>}
    <p aria-live="polite">{count ? `Mostrando ${start + 1}–${Math.min(end, count)} de ${count}` : 'Sin resultados en esta vista.'}</p>
    <div className="grid gap-3 xl:grid-cols-2">
      {tab === 'feeds' && feeds.slice(start, end).map(feed => {
        const name = feedName(feed);
        const latest = data.history.find(row => row.feedId === feed.id);
        return <article className={card} key={feed.id}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">{name}</h3>
            <span className={feed.active ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}>{feed.active ? 'Activa' : 'En pausa'}</span>
          </div>
          <p>{categoryName(feed.category)}</p><p className="text-xs">{feed.url || 'Dirección no disponible. Revisa esta fuente antes de sincronizar.'}</p>
          <p className="text-xs">Versión · {feed.version}</p>
          <p>Último intento en el historial · {latest ? date(latest.startedAt) + ' · ' + status(latest.status) : unavailable}</p>
          <div className="flex flex-wrap gap-2">
            {write && <button className={button} type="button" aria-label={'Editar fuente de ' + name} onClick={() => edit({
              action: 'feed', id: feed.id, expectedVersion: feed.version, reason: '', category: feed.category, active: feed.active,
              url: feed.url, ...(mba ? { outletId: feed.outletId } : { name: feed.name }),
            })}>Editar fuente</button>}
            {sync && feed.active && feed.url && <button className={button} type="button" aria-label={'Sincronizar ' + name}
              onClick={() => edit({ action: 'sync', id: feed.id, expectedVersion: feed.version, reason: '' })}>Sincronizar</button>}
          </div>
        </article>;
      })}
      {tab === 'outlets' && media.slice(start, end).map(row => <article className={card} key={row.id}>
        <h3 className="font-semibold">{row.name}</h3>
        <p>{countries.get(row.countryId) ?? 'País sin identificar'} · {row.websiteUrl ?? 'Sin sitio web'}</p>
        <p>Muestra · {row.sampleSize ?? unavailable} {row.sampleSize !== null && row.sampleSize < 5 && ' · Datos insuficientes'}</p>
        <p>Primera publicación · {date(row.firstPublishedAt)}</p>
        <p>Última publicación · {date(row.lastPublishedAt)}</p>
        <p className="text-xs">Versión · {row.version}</p>
        {write && <button className={button} type="button" aria-label={'Editar medio ' + row.name} onClick={() => edit({
          action: 'outlet', id: row.id, expectedVersion: row.version, reason: '', name: row.name, countryId: row.countryId, websiteUrl: row.websiteUrl,
        })}>Editar medio</button>}
      </article>)}
      {tab === 'history' && history.slice(start, end).map(row => {
        const feed = sources.get(row.feedId);
        return <article className={card} key={row.id}>
          <h3 className="font-semibold">{feed ? feedName(feed) : row.feedId} · {status(row.status)}</h3>
          {feed && <p className="text-xs">{categoryName(feed.category)} · {feed.url || 'Dirección no disponible'}</p>}
          <p>Inicio · {date(row.startedAt)}</p>
          <p>Fin · {date(row.finishedAt)}</p>
          <p>Duración · {row.finishedAt ? (Date.parse(row.finishedAt) - Date.parse(row.startedAt)) + ' ms' : unavailable}</p>
          <dl className="grid grid-cols-2 gap-2">
            {Object.entries({ Válidas: row.valid, Nuevas: row.created, Repetidas: row.repeated, Fallidas: row.failed }).map(([label, amount]) =>
              <div key={label}><dt>{label}</dt><dd className="font-semibold">{amount ?? unavailable}</dd></div>)}
          </dl>
          {row.error && <p>Incidencia · {row.error}</p>}
          {row.runId && <p className="text-xs">Lote · {row.runId} · Versión {row.feedVersion}</p>}
          <p className="text-xs">{mba ? 'Operación' : 'Intento'} · {row.id}</p>
          {row.operationId && <p className="text-xs">Operación · {row.operationId}</p>}
        </article>;
      })}
      {tab === 'audit' && audit.slice(start, end).map(row => <article className={card} key={row.id}>
        <h3 className="font-semibold">{row.action} · {status(row.status)}</h3>
        <p>{date(row.startedAt)}</p>
        <p>Operador · {row.actorUid}</p><p>Destino · {row.target}</p><p>Motivo · {row.reason}</p>
        <p className="text-xs">Operación · {row.id}</p>
      </article>)}
    </div>
    {last > 0 && <div className="flex flex-wrap items-center gap-3">
      <button type="button" className={button} disabled={!start} onClick={() => setPage(start / pageSize - 1)}>Anterior</button>
      <span>Página {start / pageSize + 1} de {last + 1}</span>
      <button type="button" className={button} disabled={page >= last} onClick={() => setPage(page + 1)}>Siguiente</button>
    </div>}
    {editor && (editor.action === 'sync' ? sync : write) && <FeedEditor initial={editor} data={data} domain={domain}
      onClose={() => setEditor(null)} busy={mutation.busy} error={mutation.error} clearError={mutation.clearError} onConfirm={confirm} />}
  </section>;
}

function Result({ value }: { value: FeedOperation }) {
  return <p role="status" className={card}>
    Resultado · {status(value.status)} · {value.id}
    {value.status !== 'COMPLETED' && ' · Revisa el historial y la auditoría antes de volver a intentarlo.'}
  </p>;
}
