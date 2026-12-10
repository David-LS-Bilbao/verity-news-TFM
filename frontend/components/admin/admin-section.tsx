'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useAdminRead } from '@/hooks/useAdminRead';
import { useAdminArea, useAdminDashboard, type AdminReadState } from './admin-context';
import type { AdminSectionName } from './admin-sections';
import type { AdminConfiguration, AdminEnvelope, AdminMetric, AdminOverview, AdminPolicies, AdminSources, AdminUsers } from '@/lib/admin/types';

const panelClass = 'rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-5';
const buttonClass = 'inline-flex min-h-11 items-center justify-center rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800';
const stateText = { available: 'Medición disponible', unavailable: 'No disponible', stale: 'Dato antiguo', not_instrumented: 'No medido' };
const environmentText = { local: 'Local con Firebase de staging', staging: 'Staging', production: 'Producción', unknown: 'No disponible' };

function date(value: string | null | undefined) {
  if (!value || !Number.isFinite(Date.parse(value))) return 'Fecha no disponible';
  return new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Madrid' }).format(new Date(value));
}
function sourceName(source: string) {
  const normalized = source.toLowerCase();
  if (normalized.includes('firebase')) return 'Firebase';
  if (normalized.includes('budget') || normalized.includes('ledger')) return 'Registro de presupuesto';
  if (normalized.includes('local') || normalized.includes('snapshot') || normalized.includes('backup')) return 'Estado local';
  if (normalized.includes('mba')) return 'MBA';
  if (normalized.includes('rss') || normalized.includes('catalog')) return 'Catálogo RSS';
  if (normalized.includes('verity') || normalized.includes('postgres') || normalized.includes('prisma')) return 'Verity / PostgreSQL';
  return 'Origen de datos';
}
function metricValue(metric?: AdminMetric) {
  if (!metric || metric.value === null || metric.state === 'unavailable' || metric.state === 'not_instrumented') return 'No disponible';
  if (metric.unit === 'datetime') return typeof metric.value === 'string' ? date(metric.value) : 'No disponible';
  const number = typeof metric.value === 'number' ? metric.value : /^\d+$/.test(metric.value) ? Number(metric.value) : NaN;
  if (!Number.isFinite(number) || number < 0 || !Number.isSafeInteger(number)) return 'No disponible';
  if (metric.unit === 'microEUR') return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 6 }).format(number / 1_000_000);
  if (metric.unit === 'bytes') {
    const units = ['B', 'KiB', 'MiB', 'GiB']; let amount = number, index = 0;
    while (amount >= 1024 && index < units.length - 1) { amount /= 1024; ++index; }
    return `${new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 }).format(amount)} ${units[index]}`;
  }
  return new Intl.NumberFormat('es-ES').format(number);
}
function MetricCard({ label, metric }: { label: string; metric?: AdminMetric }) {
  return <article className={panelClass}>
    <h3 className="text-sm font-medium text-zinc-600 dark:text-zinc-300">{label}</h3>
    <p className="mt-2 break-words text-2xl font-semibold tabular-nums">{metricValue(metric)}</p>
    <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">{metric ? stateText[metric.state] : 'No medido'}</p>
    {metric && <p className="mt-1 break-words text-xs text-zinc-500 dark:text-zinc-400">{sourceName(metric.source)} · {date(metric.asOf)} (Madrid)</p>}
  </article>;
}
function MetricGrid({ overview, labels }: { overview: AdminOverview | null | undefined; labels: Array<[string, string]> }) {
  return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{labels.map(([key, label]) => <MetricCard key={key} label={label} metric={overview?.metrics[key]} />)}</div>;
}
function ReadMetadata({ envelope }: { envelope: AdminEnvelope<unknown> }) {
  return <div className="space-y-1 text-xs text-zinc-500 dark:text-zinc-400">
    <p>Observación: {date(envelope.meta.observedAt)} (Madrid). Periodo: estado actual.</p>
    {envelope.meta.partial && <p role="status" className="font-medium text-amber-800 dark:text-amber-300">Cobertura parcial: hay fuentes o mediciones no disponibles o antiguas.</p>}
  </div>;
}
function ReadPanel<T>({ state, children }: { state: AdminReadState<T>; children: (value: T) => ReactNode }) {
  if (state.loading) return <p role="status" className={panelClass}>Consultando datos administrativos…</p>;
  if (state.error || !state.data) return <div className={`${panelClass} space-y-3`}><p role="alert">{state.error ?? 'No hay una respuesta disponible.'}</p><button className={buttonClass} type="button" onClick={state.reload}>Volver a consultar</button></div>;
  return <><ReadMetadata envelope={state.data} /><div>{children(state.data.data)}</div></>;
}
function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="space-y-2"><h2 className="text-2xl font-bold">{title}</h2>{children && <p className="text-sm text-zinc-600 dark:text-zinc-400">{children}</p>}</div>;
}

function OverviewSection() {
  const overview = useAdminDashboard();
  return <><Heading title="Resumen">Verity y MBA conservan sus propios datos. Una lectura de este panel no sincroniza RSS ni solicita IA.</Heading>
    <ReadPanel state={overview}>{data => <div className="space-y-5">
      <MetricGrid overview={data.verity} labels={[
        ['articles', 'Noticias únicas en Verity'], ['profiles', 'Perfiles de producto'], ['firebaseIdentities', 'Identidades Firebase totales'],
        ['rssUniqueFeeds', 'RSS únicos del catálogo'], ['articlesWithImage', 'Noticias con imagen'], ['activeUsers', 'Usuarios activos'],
      ]} />
      <div className={panelClass}><h3 className="font-semibold">Estado de las fuentes</h3><ul className="mt-2 space-y-2 text-sm"><li>Verity: {data.verity ? 'Respuesta recibida; consultar cobertura de mediciones.' : 'No disponible.'}</li><li>MBA: {data.mba ? 'Respuesta recibida; consultar cobertura de mediciones.' : 'No disponible; Verity sigue visible.'}</li></ul></div>
      <section className="space-y-3"><h3 className="font-semibold">Presupuesto de IA</h3><div className="grid gap-3 sm:grid-cols-3">{[
        ['budgetCapMicrosEUR', 'Techo acumulado'], ['budgetReservedMicrosEUR', 'Reservas prudentes'], ['budgetRemainingMicrosEUR', 'Saldo del límite'],
      ].map(([key, label]) => <MetricCard key={key} label={label} metric={data.local.metrics[key]} />)}</div>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">El máximo único es 4 EUR acumulados. Las reservas no son una factura; el panel no reinicia ni amplía ese límite.</p></section>
      <div className={`${panelClass} space-y-2`}><h3 className="font-semibold">Actividad y evolución</h3><p className="text-sm">Esta versión todavía no recoge visitas ni actividad diaria o mensual de usuarios. La fecha del perfil no permite medir esa actividad.</p><Link className="inline-flex min-h-11 items-center text-blue-700 dark:text-blue-300" href="/admin/ai-usage">Consultar AI Observer</Link></div>
    </div>}</ReadPanel>
    <button className={buttonClass} disabled={overview.loading} onClick={overview.reload} type="button">Actualizar datos del resumen</button>
  </>;
}
function UsersSection() {
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [page, setPage] = useState(0);
  const cursor = cursors[page];
  const read = useAdminRead<AdminUsers>(`/api/internal/admin/users?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
  return <><Heading title="Usuarios y accesos">Consulta paginada de cuentas y perfiles de producto. Una cuenta puede existir sin haber creado todavía un perfil.</Heading>
    <ReadPanel state={read}>{data => <div className="space-y-4">
      {!data.items.length && <p className={panelClass}>No hay usuarios en esta página.</p>}
      <div className="grid gap-3 xl:grid-cols-2">{data.items.map(user => <article key={user.uid} className={`${panelClass} space-y-3`}>
        <div><h3 className="break-words font-semibold">{user.displayName || 'Sin nombre público'}</h3><p className="break-all text-sm">{user.email || 'Sin correo disponible'}</p><p className="mt-1 break-all text-xs text-zinc-500">UID: {user.uid}</p></div>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-zinc-500">Proveedor</dt><dd className="break-words">{user.providers.length ? user.providers.map(provider => provider === 'google.com' ? 'Google' : provider === 'password' ? 'Correo y contraseña' : 'Otro proveedor').join(', ') : 'No disponible'}</dd></div>
          <div><dt className="text-zinc-500">Correo</dt><dd>{user.emailVerified ? 'Verificado' : 'Sin verificar'}</dd></div>
          <div><dt className="text-zinc-500">Acceso</dt><dd>{user.disabled ? 'Bloqueado' : 'Habilitado'}</dd></div>
          <div><dt className="text-zinc-500">Administración</dt><dd>{user.admin ? 'Sí' : 'No'}</dd></div>
          <div><dt className="text-zinc-500">Plan de producto</dt><dd>{user.profile?.plan ?? 'Sin perfil de producto'}</dd></div>
          <div><dt className="text-zinc-500">Análisis profundo</dt><dd>{user.profile ? (user.profile.plan === 'PREMIUM' || user.profile.deepAnalysis ? 'Permitido por plan o concesión' : 'Sin concesión') : 'Sin perfil de producto'}</dd></div>
        </dl>
      </article>)}</div>
      <p className="text-xs text-zinc-500">El permiso administrativo no concede PREMIUM. La edición y la revocación de sesiones todavía no están disponibles en esta pantalla.</p>
    </div>}</ReadPanel>
    <div className="flex flex-wrap items-center gap-3"><button className={buttonClass} type="button" disabled={read.loading || page === 0} onClick={() => setPage(current => current - 1)}>Anterior</button><span className="text-sm">Página {page + 1}</span><button className={buttonClass} type="button" disabled={read.loading || !read.data?.data.nextCursor} onClick={() => { const next = read.data?.data.nextCursor; if (next) { setCursors(current => [...current.slice(0, page + 1), next]); setPage(current => current + 1); } }}>Siguiente</button></div>
  </>;
}
function PlansSection() {
  const read = useAdminRead<AdminPolicies>('/api/internal/admin/access-policies');
  return <><Heading title="Planes y límites">Límites actuales del producto, en modo consulta.</Heading><ReadPanel state={read}>{data => <div className="space-y-4"><div className="grid gap-3 sm:grid-cols-2">{data.plans.map(plan => <article key={plan.key} className={`${panelClass} space-y-2`}><h3 className="text-lg font-semibold">{plan.key}</h3><p>{new Intl.NumberFormat('es-ES').format(plan.monthlyAnalysisLimit)} análisis al mes</p><p>{new Intl.NumberFormat('es-ES').format(plan.monthlyChatLimit)} mensajes al mes</p></article>)}</div><p className="text-sm">La cuota es un máximo mensual: el chat requiere un plan o permiso funcional compatible. La administración no concede suscripción.</p><p className="text-xs text-zinc-500">La edición todavía no está disponible. Esta consulta conserva el consumo y el presupuesto.</p></div>}</ReadPanel></>;
}
function SourcesSection() {
  const read = useAdminRead<AdminSources>('/api/internal/admin/sources');
  const [category, setCategory] = useState('all');
  return <><Heading title="Noticias y RSS">Catálogo efectivo de Verity. Consultarlo no descarga ni sincroniza los feeds.</Heading><ReadPanel state={read}>{data => {
    const categories = [...new Set(data.items.map(item => item.category))].sort();
    const items = category === 'all' ? data.items : data.items.filter(item => item.category === category);
    return <div className="space-y-4"><label className="block text-sm font-medium">Categoría<select aria-label="Filtrar catálogo por categoría" value={category} onChange={event => setCategory(event.target.value)} className="mt-2 block min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 dark:border-zinc-700 dark:bg-zinc-900"><option value="all">Todas las categorías</option>{categories.map(value => <option key={value} value={value}>{value === 'espana' ? 'Nacional' : value}</option>)}</select></label>
      <p className="text-sm">{items.length} referencias del catálogo en esta vista. Un mismo feed puede pertenecer a más de una categoría.</p>
      <div className="grid gap-3 xl:grid-cols-2">{items.map(item => <article key={item.id} className={`${panelClass} space-y-2`}><h3 className="font-semibold">{item.publisher}</h3><p className="text-xs font-medium text-blue-700 dark:text-blue-300">{item.category === 'espana' ? 'Nacional' : item.category}</p><p className="break-all text-xs text-zinc-600 dark:text-zinc-400">{item.url}</p></article>)}</div>
      {!items.length && <p className={panelClass}>No hay referencias para esta categoría.</p>}
      <p className={`${panelClass} text-sm`}>Historial por fuente no disponible. La edición y la sincronización de este catálogo todavía no están disponibles en esta pantalla.</p>
    </div>;
  }}</ReadPanel></>;
}
function MbaSection() {
  const read = useAdminDashboard();
  return <><Heading title="Media Bias Atlas">Datos de su propia base. Las cifras no se suman al catálogo de Verity.</Heading><ReadPanel state={read}>{data => <div className="space-y-4">
    {!data.mba && <p role="alert" className={panelClass}>MBA no está disponible. Las noticias de Verity mantienen su propio servicio.</p>}
    <MetricGrid overview={data.mba} labels={[
      ['countries', 'Países'], ['outlets', 'Medios'], ['feeds', 'Feeds MBA'], ['activeFeeds', 'Feeds activos'],
      ['articles', 'Artículos MBA'], ['completedAnalyses', 'Análisis completados'], ['pendingAnalyses', 'Análisis pendientes'],
    ]} />
    <div className={`${panelClass} space-y-2`}><p className="text-sm">Los perfiles de medios dependen de la muestra y fechas observadas. Las opciones de gestión todavía no están disponibles en esta pantalla.</p><Link href="/medios" className="inline-flex min-h-11 items-center text-blue-700 dark:text-blue-300">Abrir Explorador de medios</Link></div>
  </div>}</ReadPanel></>;
}
function SystemSection() {
  const read = useAdminDashboard();
  return <><Heading title="Sistema y datos">Mediciones de la configuración local. Consultarlas no inicia mantenimiento ni crea copias.</Heading><ReadPanel state={read}>{data => <div className="space-y-4">
    <div className={panelClass}><h3 className="font-semibold">Almacenamiento</h3><p className="mt-2 text-sm">Estado: {{ normal: 'Normal', warning: 'Aviso de capacidad', retention_due: 'Retención pendiente de revisar', blocked: 'Nuevas ingestas bloqueadas', unknown: 'No disponible' }[data.local.storageState]}</p><p className="mt-2 text-sm">Retención: {data.local.retentionMode === 'preview' ? 'Vista previa, sin borrado automático' : 'No disponible'}. El presupuesto de 40 GiB es lógico y conjunto; no es una cuota física de Docker.</p></div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{[
      ['usedBytes', 'Datos PostgreSQL conjuntos'], ['databaseBudgetBytes', 'Presupuesto lógico'], ['remainingBytes', 'Margen del presupuesto'],
      ['freeSystemBytes', 'Espacio libre del sistema'], ['freeBackupBytes', 'Espacio libre de copias'], ['minFreeBytes', 'Margen mínimo libre'],
      ['backupBytes', 'Tamaño de copias'], ['backupVerifiedAt', 'Última copia verificada'], ['retentionEligibleArticles', 'Noticias candidatas a retención'],
      ['newsRetentionDays', 'Antigüedad de retención (días)'], ['dailyCopies', 'Copias diarias configuradas'], ['weeklyCopies', 'Copias semanales configuradas'],
    ].map(([key, label]) => <MetricCard key={key} label={label} metric={data.local.metrics[key]} />)}</div>
    <p className={`${panelClass} text-sm`}>No se borran noticias ni se restaura sobre la base activa desde esta pantalla. Las copias locales no sustituyen una copia externa al PC. Las acciones de mantenimiento todavía no están disponibles en esta pantalla.</p>
  </div>}</ReadPanel></>;
}
function SecuritySection() {
  return <><Heading title="Seguridad y auditoría">Consulta del alcance disponible; no cambia cuentas ni permisos.</Heading><div className={`${panelClass} space-y-3`}><h3 className="font-semibold">Auditoría de cambios</h3><p>Registro de cambios no disponible. Esta pantalla todavía no permite conocer el número de incidencias.</p><h3 className="font-semibold">Autorización</h3><p>Las consultas requieren administración verificada por el servidor. PREMIUM o conocer una URL no conceden este acceso.</p><h3 className="font-semibold">Operaciones sensibles</h3><p>Asignación de propietario, delegaciones, bloqueos y revocaciones todavía no están disponibles en este panel. Entrar con Google no demuestra por sí solo un segundo factor de la aplicación.</p></div></>;
}
function ConfigurationSection() {
  const read = useAdminRead<AdminConfiguration>('/api/internal/admin/configuration');
  const enabled = (value: boolean | null) => value === true ? 'Activado' : value === false ? 'Desactivado' : 'No disponible';
  return <><Heading title="Configuración">Valores efectivos admitidos para consulta; no muestra claves o variables privadas.</Heading><ReadPanel state={read}>{data => <div className={`${panelClass} space-y-4`}><dl className="grid gap-4 sm:grid-cols-2">
    <div><dt className="text-sm text-zinc-500">Entorno</dt><dd>{environmentText[data.environment]}</dd></div>
    <div><dt className="text-sm text-zinc-500">IA compartida</dt><dd>{enabled(data.aiEnabled)}</dd></div>
    <div><dt className="text-sm text-zinc-500">Tareas de fondo generales</dt><dd>{enabled(data.backgroundJobsEnabled)}</dd></div>
    <div><dt className="text-sm text-zinc-500">Modo semántico</dt><dd>{({ off: 'Desactivado', parallel: 'Búsqueda semántica paralela', qualified: 'Búsqueda semántica validada', legacy: 'Configuración heredada' } as Record<string, string>)[data.semanticMode] ?? 'No disponible'}</dd></div>
    </dl><p className="text-sm">Los modelos y versiones registrados se consultan en AI Observer. La edición de configuración todavía no está disponible. Los cambios de modelos o instrucciones de IA requieren una validación previa.</p><Link className="inline-flex min-h-11 items-center text-blue-700 dark:text-blue-300" href="/admin/ai-usage">Ver versiones en AI Observer</Link></div>}</ReadPanel></>;
}

export function AdminSection({ section }: { section: AdminSectionName }) {
  const { uid } = useAdminArea();
  switch (section) {
    case 'overview': return <OverviewSection />;
    case 'users': return <UsersSection key={uid} />;
    case 'plans': return <PlansSection />;
    case 'sources': return <SourcesSection key={uid} />;
    case 'mba': return <MbaSection />;
    case 'system': return <SystemSection />;
    case 'security': return <SecuritySection />;
    case 'configuration': return <ConfigurationSection />;
  }
}
