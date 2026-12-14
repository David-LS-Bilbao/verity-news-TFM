'use client';

import { useState } from 'react';
import { useAdminRead } from '@/hooks/useAdminRead';
import { ADMIN_OPERATION_LABELS, type AdminAudit, type AdminOperation } from '@/lib/admin/access-types';
const panel = 'rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-5';
const button = 'inline-flex min-h-11 items-center justify-center rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800';
function date(value: string | null) { return value && Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Madrid' }).format(new Date(value)) + ' (Madrid)' : 'Sin confirmación final'; }
function actionName(action: string) {
  if (/administration|delegation/.test(action)) return 'Cambio de administración';
  if (/revoke/.test(action)) return 'Revocación de sesiones';
  if (/status|disable|enable/.test(action)) return 'Cambio del estado de acceso';
  if (/access|plan|entitlement/.test(action)) return 'Cambio de plan o concesión';
  return 'Operación administrativa';
}
function snapshot(value: Record<string, unknown> | null) {
  if (!value) return 'Sin lectura confirmada';
  const fields: string[] = [];
  if (value.plan === 'FREE' || value.plan === 'PREMIUM') fields.push('Plan ' + value.plan);
  if (typeof value.deepAnalysis === 'boolean') fields.push(value.deepAnalysis ? 'Análisis profundo permitido' : 'Sin concesión de análisis profundo');
  if (typeof value.disabled === 'boolean') fields.push(value.disabled ? 'Cuenta bloqueada' : 'Cuenta habilitada');
  if (typeof value.admin === 'boolean') fields.push(value.admin ? 'Administración habilitada' : 'Sin administración');
  if (Array.isArray(value.capabilities)) fields.push(String(value.capabilities.length) + ' permisos delegados');
  return fields.length ? fields.join(' · ') : 'Campos de la operación registrados';
}
function AuditItem({ item }: { item: AdminOperation }) {
  const uncertain = ['PENDING', 'PARTIAL', 'RECONCILIATION_REQUIRED'].includes(item.status);
  return <article className={`${panel} space-y-3`}>
    <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="font-semibold">{actionName(item.action)}</h3><span className={`rounded-full px-3 py-1 text-xs font-medium ${uncertain ? 'bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-200' : 'bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200'}`}>{ADMIN_OPERATION_LABELS[item.status]}</span></div>
    <dl className="grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-zinc-500">Referencia</dt><dd className="break-all">{item.id}</dd></div><div><dt className="text-zinc-500">Cuenta afectada</dt><dd className="break-all">{item.targetUid}</dd></div><div><dt className="text-zinc-500">Autor de la solicitud</dt><dd className="break-all">{item.actorUid}</dd></div><div><dt className="text-zinc-500">Inicio</dt><dd>{date(item.createdAt)}</dd></div><div><dt className="text-zinc-500">Confirmación final</dt><dd>{date(item.completedAt)}</dd></div></dl>
    <p className="whitespace-pre-wrap break-words text-sm">Motivo: {item.reason}</p>
    <dl className="grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-zinc-500">Antes</dt><dd>{snapshot(item.before)}</dd></div><div><dt className="text-zinc-500">Después</dt><dd>{snapshot(item.after)}</dd></div></dl>
    {uncertain && <p className="text-sm font-medium text-amber-900 dark:text-amber-200">Este estado no confirma un cambio completo. Revisa el resultado registrado antes de repetir una operación sobre esta cuenta.</p>}
  </article>;
}
export function AdminAuditSection() {
  const [cursors, setCursors] = useState<Array<string | null>>([null]), [page, setPage] = useState(0);
  const read = useAdminRead<AdminAudit>(`/api/internal/admin/audit?limit=20${cursors[page] ? '&cursor=' + encodeURIComponent(cursors[page]!) : ''}`);
  return <>
    <div className="space-y-2"><h2 className="text-2xl font-bold">Seguridad y auditoría</h2><p className="text-sm text-zinc-600 dark:text-zinc-400">Registro de solicitudes administrativas y sus resultados. Una intención registrada o un resultado parcial no equivalen a una operación completada.</p></div>
    <div className={`${panel} space-y-2 text-sm`}><h3 className="font-semibold">Acceso y operaciones protegidas</h3><p>Las consultas requieren administración verificada. Los cambios requieren permisos actuales y, según la operación, un nuevo inicio de sesión o un segundo factor TOTP.</p><p>La propiedad no se asigna ni transfiere desde este panel. El registro no se puede editar o borrar aquí; no se presenta como inviolable.</p></div>
    {read.loading ? <p role="status" className={panel}>Consultando registro administrativo…</p> : read.error || !read.data ? <div className={`${panel} space-y-3`}><p role="alert">No se ha podido consultar el registro. Su ausencia no demuestra que no haya incidencias.</p><button className={button} type="button" onClick={read.reload}>Volver a consultar auditoría</button></div> : <>
      <p className="text-xs text-zinc-500">Observación: {date(read.data.meta.observedAt)}. Esta página contiene {read.data.data.items.length} operaciones; no es un recuento global de incidencias.</p>
      {!read.data.data.items.length && <p className={panel}>No hay operaciones en esta página del registro.</p>}
      <div className="space-y-3">{read.data.data.items.map(item => <AuditItem key={item.id} item={item} />)}</div>
    </>}
    <div className="flex flex-wrap items-center gap-3"><button className={button} type="button" disabled={read.loading || page === 0} onClick={() => setPage(current => current - 1)}>Anterior</button><span className="text-sm">Página {page + 1}</span><button className={button} type="button" disabled={read.loading || !read.data?.data.nextCursor} onClick={() => { const next = read.data?.data.nextCursor; if (next) { setCursors(current => [...current.slice(0, page + 1), next]); setPage(current => current + 1); } }}>Siguiente</button><button className={button} type="button" disabled={read.loading} onClick={read.reload}>Actualizar registro</button></div>
  </>;
}