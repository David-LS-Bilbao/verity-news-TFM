'use client';
import { privateReason, reasonNotice, reasonWarning } from '@/lib/admin/reason';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useAdminRead } from '@/hooks/useAdminRead';
import { useAdminAuthority } from '@/hooks/useAdminAuthority';
import { useAdminMutation } from '@/hooks/useAdminMutation';
import { useAdminArea } from './admin-context';
import type { AdminUser, AdminUsers } from '@/lib/admin/types';
import { ADMIN_CAPABILITIES, ADMIN_CAPABILITY_LABELS, ADMIN_OPERATION_LABELS, type AdminAccessSnapshot, type AdminAuthority, type AdminCapability, type AdminMutationAction, type AdminMutationRequest, type AdminOperation } from '@/lib/admin/access-types';

const panel = 'rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-5';
const button = 'inline-flex min-h-11 items-center justify-center rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800';
const primaryButton = 'inline-flex min-h-11 items-center justify-center rounded-lg border border-blue-700 bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-blue-600 dark:bg-blue-600 dark:hover:bg-blue-700';
const field = 'mt-1 block min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950';
function date(value: string | null) { return value && Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Madrid' }).format(new Date(value)) + ' (Madrid)' : 'Sin fecha disponible'; }
function localInput(value = new Date().toISOString()) {
  const d = new Date(value), pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function permitted(authority: AdminAuthority | null, capability: AdminCapability) {
  return authority?.writesAvailable === true && (authority.owner === true || Array.isArray(authority.capabilities) && authority.capabilities.includes(capability));
}
function UserCard({ user, select }: { user: AdminUser; select: () => void }) {
  return <article className={`${panel} space-y-3`}>
    <div><h3 className="break-words font-semibold">{user.displayName || 'Sin nombre público'}</h3><p className="break-all text-sm">{user.email || 'Sin correo disponible'}</p><p className="mt-1 break-all text-xs text-zinc-500">UID: {user.uid}</p></div>
    <dl className="grid grid-cols-2 gap-3 text-sm">
      <div><dt className="text-zinc-500">Proveedor</dt><dd className="break-words">{user.providers.length ? user.providers.map(provider => provider === 'google.com' ? 'Google' : provider === 'password' ? 'Correo y contraseña' : 'Otro proveedor').join(', ') : 'No disponible'}</dd></div>
      <div><dt className="text-zinc-500">Correo</dt><dd>{user.emailVerified ? 'Verificado' : 'Sin verificar'}</dd></div>
      <div><dt className="text-zinc-500">Acceso</dt><dd>{user.disabled ? 'Bloqueado' : 'Habilitado'}</dd></div>
      <div><dt className="text-zinc-500">Administración</dt><dd>{user.admin ? 'Sí' : 'No'}</dd></div>
      <div><dt className="text-zinc-500">Plan de producto</dt><dd>{user.profile?.plan ?? 'Sin perfil de producto'}</dd></div>
      <div><dt className="text-zinc-500">Análisis profundo</dt><dd>{user.profile ? (user.profile.plan === 'PREMIUM' || user.profile.deepAnalysis ? 'Permitido por plan o concesión' : 'Sin concesión') : 'Sin perfil de producto'}</dd></div>
    </dl>
    {user.profile ? <button type="button" className={button} onClick={select}>Ver acceso de {user.displayName || user.email || user.uid}</button> : <p className="text-xs text-zinc-500">La consulta conserva esta cuenta sin crear un perfil de producto.</p>}
  </article>;
}
export function AdminUserManagement() {
  const { uid } = useAdminArea();
  const authorityRead = useAdminAuthority();
  const value = authorityRead.data?.data;
  const authority = value && value.uid === uid ? value : null;
  const [cursors, setCursors] = useState<Array<string | null>>([null]), [page, setPage] = useState(0);
  const [selected, setSelected] = useState<AdminUser | null>(null);
  const [lookupUid, setLookupUid] = useState(''), [lookupError, setLookupError] = useState<string | null>(null), [selectionRevision, setSelectionRevision] = useState(0);
  function selectUser(user: AdminUser) { setSelected(user); setSelectionRevision(current => current + 1); }
  function lookup(event: FormEvent) {
    event.preventDefault(); setLookupError(null);
    if (!lookupUid || lookupUid.length > 128 || /[\u0000-\u001f\u007f]/.test(lookupUid) || lookupUid === '.' || lookupUid === '..') { setLookupError('Introduce un UID válido de hasta 128 caracteres.'); return; }
    selectUser({ uid: lookupUid, email: null, displayName: null, providers: [], emailVerified: false, disabled: false, admin: false, profile: null });
  }
  const read = useAdminRead<AdminUsers>(`/api/internal/admin/users?limit=20${cursors[page] ? `&cursor=${encodeURIComponent(cursors[page]!)}` : ''}`);
  return <>
    <div className="space-y-2"><h2 className="text-2xl font-bold">Usuarios y accesos</h2><p className="text-sm text-zinc-600 dark:text-zinc-400">Cuentas y perfiles de producto por separado. Los cambios requieren permiso, motivo y confirmación; conservan el consumo y el presupuesto.</p></div>
    {authorityRead.loading && <p role="status">Consultando permisos de gestión…</p>}
    {authorityRead.error && <div className={panel}><p role="alert">No se han podido comprobar los permisos de gestión. Las escrituras permanecen bloqueadas.</p><button className={`${button} mt-3`} type="button" onClick={authorityRead.reload}>Volver a consultar permisos</button></div>}
    {authority && !authority.owner && !authority.capabilities?.some(cap => cap.startsWith('users.')) && <p className={`${panel} text-sm`}>Tu cuenta dispone de consultas. La gestión requiere una configuración explícita de propietario o permisos delegados; no se concede por ser administrador.</p>}
    {authority && !authority.writesAvailable && (authority.owner || authority.capabilities?.some(cap => cap.startsWith('users.'))) && <p className={`${panel} text-sm`}>Las escrituras están bloqueadas mientras se comprueba la coordinación y el registro de operaciones. Puedes seguir consultando los datos.</p>}    {authority?.reauthenticationRequired && <p className={`${panel} text-sm`}>Para bloquear, reactivar, revocar sesiones o cambiar administración debes volver a iniciar sesión. Renovar el token no sustituye un nuevo inicio de sesión.</p>}
    <form className={`${panel} space-y-3`} onSubmit={lookup}>
      <label className="block text-sm font-medium">Consultar una cuenta por UID<input className={field} value={lookupUid} onChange={event => setLookupUid(event.target.value)} maxLength={128} autoComplete="off" spellCheck={false} required /></label>
      <p className="text-xs text-zinc-500">Consulta exacta, también fuera de esta página. No busca por correo ni recorre todas las cuentas.</p>
      {lookupError && <p role="alert" className="text-sm">{lookupError}</p>}
      <button className={button} type="submit">Consultar UID</button>
    </form>
    {read.loading ? <p role="status" className={panel}>Consultando cuentas…</p> : read.error || !read.data ? <div className={panel}><p role="alert">{read.error ?? 'No se ha podido consultar la lista.'}</p><button type="button" className={`${button} mt-3`} onClick={read.reload}>Volver a consultar usuarios</button></div> : <>
      <p className="text-xs text-zinc-500">Observación: {date(read.data.meta.observedAt)}. El orden corresponde a la paginación de Firebase.</p>
      {!read.data.data.items.length && <p className={panel}>No hay usuarios en esta página.</p>}
      <div className="grid gap-3 xl:grid-cols-2">{read.data.data.items.map(user => <UserCard key={user.uid} user={user} select={() => selectUser(user)} />)}</div>
    </>}
    <div className="flex flex-wrap items-center gap-3"><button className={button} type="button" disabled={read.loading || page === 0} onClick={() => { setSelected(null); setPage(current => current - 1); }}>Anterior</button><span className="text-sm">Página {page + 1}</span><button className={button} type="button" disabled={read.loading || !read.data?.data.nextCursor} onClick={() => { const next = read.data?.data.nextCursor; if (next) { setSelected(null); setCursors(current => [...current.slice(0, page + 1), next]); setPage(current => current + 1); } }}>Siguiente</button></div>
    {selected && <UserAccess key={JSON.stringify([selected.uid, selectionRevision])} user={selected} authority={authority} close={() => setSelected(null)} />}
  </>;
}
function UserAccess({ user, authority, close }: { user: AdminUser; authority: AdminAuthority | null; close: () => void }) {
  const read = useAdminRead<AdminAccessSnapshot>('/api/internal/admin/users/' + encodeURIComponent(user.uid) + '/access');
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  return <section className={`${panel} space-y-4`} aria-labelledby="user-access-heading">
    <div className="flex flex-wrap items-start justify-between gap-3"><h3 id="user-access-heading" tabIndex={-1} ref={heading} className="break-all text-xl font-semibold outline-none">Acceso de {user.displayName || user.email || user.uid}</h3><button className={button} type="button" onClick={close}>Cerrar detalle</button></div>
    {read.loading ? <p role="status">Consultando acceso actual…</p> : read.error || !read.data ? <p role="alert">{read.error ?? 'El acceso de esta cuenta no está disponible.'}</p> : <AccessEditor key={read.data.data.version} access={read.data.data} authority={authority} refresh={read.reload} />}
    <button className={button} type="button" disabled={read.loading} onClick={read.reload}>Consultar acceso actual</button>
  </section>;
}
const modeLabel: Record<AdminMutationAction, string> = { access: 'Cambiar plan o concesión', status: 'Cambiar bloqueo de acceso', 'revoke-sessions': 'Revocar sesiones', administration: 'Cambiar administración' };
function AccessEditor({ access, authority: candidateAuthority, refresh }: { access: AdminAccessSnapshot; authority: AdminAuthority | null; refresh: () => void }) {
  const { allowed, uid } = useAdminArea();
  const authority = allowed && uid && candidateAuthority?.uid === uid ? candidateAuthority : null;
  const mutation = useAdminMutation();
  const [mode, setMode] = useState<AdminMutationAction>('access');
  const [plan, setPlan] = useState(access.override?.plan ?? 'base'), [deep, setDeep] = useState(access.override?.deepAnalysis === undefined || access.override?.deepAnalysis === null ? 'base' : access.override.deepAnalysis ? 'yes' : 'no');
  const [start, setStart] = useState(localInput(access.override?.startsAt)), [end, setEnd] = useState(access.override?.expiresAt ? localInput(access.override.expiresAt) : ''), [reason, setReason] = useState('');
  const [admin, setAdmin] = useState(access.admin), [caps, setCaps] = useState<AdminCapability[]>(access.capabilities);
  const [draft, setDraft] = useState<AdminMutationRequest | null>(null), [validation, setValidation] = useState<string | null>(null);
  const confirmationHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (draft) confirmationHeading.current?.focus(); }, [draft]);
  const targetAllowed = !access.owner && (authority?.owner === true || !access.admin);
  const ownOwnerAccess = access.owner === true && access.admin === true && access.uid === uid && authority?.owner === true;
  const fresh = authority?.reauthenticationRequired === false;
  const options: AdminMutationAction[] = [];
  if ((targetAllowed || ownOwnerAccess) && permitted(authority, 'users.plan.write')) options.push('access');
  if (targetAllowed && permitted(authority, 'users.status.write')) options.push('status');
  if (targetAllowed && permitted(authority, 'users.sessions.revoke')) options.push('revoke-sessions');
  if (!access.owner && authority?.owner && authority.writesAvailable) options.push('administration');
  const action = options.includes(mode) ? mode : options[0];
  const sensitiveBlocked = action && action !== 'access' && (!fresh || action === 'administration' && authority?.mfaRequired !== false);
  const inFlight = mutation.phase === 'submitting';
  const unresolved = mutation.phase === 'pending' || mutation.phase === 'uncertain';
  function prepare(event: FormEvent) {
    event.preventDefault(); setValidation(null);
    if (!action || sensitiveBlocked || !options.includes(action)) return;
    const trimmed = reason.trim(); if (trimmed.length < 10 || trimmed.length > 500) { setValidation('Explica el motivo con entre 10 y 500 caracteres.'); return; }
    if (privateReason(trimmed)) { setValidation(reasonWarning); return; }
    const payload: Record<string, unknown> = { expectedVersion: access.version, reason: trimmed };
    if (action === 'access') {
      const from = new Date(start), until = end ? new Date(end) : null;
      if (!Number.isFinite(from.getTime()) || until && (!Number.isFinite(until.getTime()) || until <= from)) { setValidation('La fecha de fin debe ser posterior al inicio y las fechas deben ser válidas.'); return; }
      Object.assign(payload, { plan: plan === 'base' ? null : plan, deepAnalysis: deep === 'base' ? null : deep === 'yes', startsAt: from.toISOString(), expiresAt: until?.toISOString() ?? null });
    } else if (action === 'status') payload.disabled = !access.disabled;
    else if (action === 'administration') Object.assign(payload, { admin, capabilities: admin ? caps : [] });
    setDraft({ uid: access.uid, action, payload });
  }
  return <div className="space-y-4">
    <dl className="grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-zinc-500">Plan efectivo</dt><dd>{access.plan}</dd></div><div><dt className="text-zinc-500">Plan de base</dt><dd>{access.basePlan}</dd></div><div><dt className="text-zinc-500">Análisis profundo efectivo</dt><dd>{access.deepAnalysis ? 'Permitido' : 'Sin concesión'}</dd></div><div><dt className="text-zinc-500">Estado de la cuenta</dt><dd>{access.disabled ? 'Bloqueada' : 'Habilitada'}</dd></div><div><dt className="text-zinc-500">Autoridad</dt><dd>{access.owner ? 'Propietario protegido' : access.admin ? 'Administrador' : 'Lector'}</dd></div><div><dt className="text-zinc-500">Concesión programada</dt><dd>{access.override ? `Desde ${date(access.override.startsAt)}; ${access.override.expiresAt ? 'hasta ' + date(access.override.expiresAt) : 'sin caducidad'}` : 'Sin cambio programado'}</dd></div></dl>
    {access.owner && <p className="text-sm">{ownOwnerAccess ? 'Puedes cambiar tu propio plan y concesiones. Tu autoridad, bloqueo y revocación de sesiones siguen protegidos desde este panel.' : 'Esta cuenta propietaria está protegida. Solo su titular, con propiedad verificada, puede cambiar su propio plan y concesiones.'} La propiedad administrativa no concede PREMIUM automáticamente.</p>}
    {!options.length && !access.owner && <p className="text-sm">Consulta disponible. No tienes un permiso de gestión habilitado para esta cuenta.</p>}
    {!!options.length && !draft && <form className="space-y-4" onSubmit={prepare}>
      <p className="text-sm">Paso 1 de 2. Completa los datos y el motivo. Al pulsar «Guardar cambios» verás un resumen; los cambios se aplicarán solo al confirmarlo.</p>
      <label className="block text-sm font-medium">Operación<select className={field} value={action} onChange={event => setMode(event.target.value as AdminMutationAction)}>{options.map(value => <option key={value} value={value}>{modeLabel[value]}</option>)}</select></label>
      {action === 'access' && <><div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm font-medium">Plan concedido<select className={field} value={plan} onChange={event => setPlan(event.target.value)}><option value="base">Usar plan de base</option><option value="FREE">FREE</option><option value="PREMIUM">PREMIUM</option></select></label><label className="block text-sm font-medium">Concesión de análisis profundo<select className={field} value={deep} onChange={event => setDeep(event.target.value)}><option value="base">Usar concesión de base</option><option value="yes">Permitir</option><option value="no">Retirar concesión</option></select></label><label className="block text-sm font-medium">Inicio<input className={field} type="datetime-local" value={start} onChange={event => setStart(event.target.value)} required /></label><label className="block text-sm font-medium">Fin (opcional)<input className={field} type="datetime-local" value={end} onChange={event => setEnd(event.target.value)} /></label></div><p className="text-xs text-zinc-500">Fechas en el horario de este dispositivo. Sin fecha final, la concesión continúa hasta otra modificación. PREMIUM mantiene los permisos propios de su plan; al caducar se vuelve al acceso de base. No se reinician consumo ni gasto.</p></>}
      {action === 'status' && <p className="text-sm">Se solicitará {access.disabled ? 'reactivar' : 'bloquear'} la cuenta. Sus datos se conservan; revocar sesiones es una operación separada.</p>}
      {action === 'revoke-sessions' && <p className="text-sm">Se revocarán las sesiones de esta cuenta. No se borran sus datos ni se cambia su plan.</p>}
      {action === 'administration' && <fieldset className="space-y-3"><legend className="font-medium">Administración delegada</legend><label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={admin} onChange={event => setAdmin(event.target.checked)} />Conceder administración</label>{admin && <div className="grid gap-2 sm:grid-cols-2">{ADMIN_CAPABILITIES.map(cap => <label key={cap} className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={caps.includes(cap)} onChange={event => setCaps(current => event.target.checked ? [...current, cap] : current.filter(value => value !== cap))} />{ADMIN_CAPABILITY_LABELS[cap]}</label>)}</div>}<p className="text-xs text-zinc-500">La propiedad no se asigna ni transfiere desde este formulario. Un alta requiere renovar la sesión del destinatario; una retirada se comprueba en su siguiente petición.</p></fieldset>}
      {sensitiveBlocked && <p role="alert" className="text-sm">{!fresh ? 'Vuelve a iniciar sesión antes de confirmar esta operación sensible.' : 'La delegación requiere un segundo factor TOTP verificado; el acceso con Google por sí solo no basta.'}</p>}
      <label className="block text-sm font-medium">Motivo del cambio<textarea aria-describedby="access-reason-notice" className={`${field} min-h-24`} value={reason} onChange={event => setReason(event.target.value)} minLength={10} maxLength={500} required /></label>
      <p id="access-reason-notice" className="text-sm">{reasonNotice}</p>
      {validation && <p role="alert" className="text-sm">{validation}</p>}
      <button className={`${primaryButton} w-full sm:w-auto`} type="submit" disabled={Boolean(sensitiveBlocked)}>Guardar cambios</button>
    </form>}
    {draft && <div className="space-y-3 rounded-lg border border-blue-200 bg-blue-50 p-4 dark:border-blue-900 dark:bg-blue-950" role="group" aria-label="Confirmación de operación">
      <p className="text-sm font-medium">Paso 2 de 2 · Cambios pendientes de guardar</p>
      <h4 ref={confirmationHeading} tabIndex={-1} className="font-semibold outline-none">Revisa antes de confirmar</h4><p className="text-sm">{modeLabel[draft.action]} para la cuenta seleccionada.</p><p className="break-all text-sm">UID: {draft.uid}</p><p className="whitespace-pre-wrap break-words text-sm">Motivo: {String(draft.payload.reason)}</p>
      {draft.action === 'access' && <p className="text-sm">Plan: {String(draft.payload.plan ?? 'de base')}. Análisis profundo: {draft.payload.deepAnalysis === null ? 'concesión de base' : draft.payload.deepAnalysis ? 'permitir' : 'retirar concesión'}. Inicio: {date(String(draft.payload.startsAt))}; {draft.payload.expiresAt ? 'fin: ' + date(String(draft.payload.expiresAt)) : 'sin caducidad'}.</p>}
      {draft.action === 'status' && <p className="text-sm">Estado solicitado: {draft.payload.disabled ? 'Bloqueada' : 'Habilitada'}. Los datos se conservan.</p>}
      {draft.action === 'administration' && <p className="text-sm">Administración: {draft.payload.admin ? 'habilitada' : 'retirada'}; {Array.isArray(draft.payload.capabilities) ? draft.payload.capabilities.length : 0} permisos delegados. La propiedad permanece protegida.</p>}
      <p className="text-xs">La operación se registra con su motivo y versión esperada. Un fallo de conexión no confirma que se haya aplicado o descartado.</p>
      <div className="flex flex-wrap gap-3"><button className={`${primaryButton} w-full sm:w-auto`} type="button" disabled={inFlight || unresolved || mutation.phase === 'completed' || mutation.code === 'VERSION_CONFLICT'} onClick={() => void mutation.submit(draft)}>{inFlight ? 'Guardando cambios…' : 'Confirmar y guardar cambios'}</button><button className={button} type="button" disabled={inFlight || unresolved} onClick={() => setDraft(null)}>Editar propuesta</button></div>
    </div>}
    {mutation.error && <p role="alert" className="text-sm">{mutation.error}</p>}
    {mutation.operation && <div className="space-y-2 text-sm" role="status"><p>Resultado: {ADMIN_OPERATION_LABELS[mutation.operation.status]}.</p><p className="break-all">Referencia: {mutation.operation.id}</p>{mutation.phase === 'completed' ? <p>Operación confirmada por el servidor. Consulta el acceso actual para ver la versión vigente.</p> : <p>Este resultado no acredita un cambio completo. Consulta su estado y la auditoría antes de preparar otra operación.</p>}</div>}
    {unresolved && <div className="space-y-2 text-sm"><p>El resultado sigue pendiente de comprobar. No prepares otro cambio sobre esta cuenta hasta revisarlo.</p><Link className="inline-flex min-h-11 items-center text-blue-700 dark:text-blue-300" href="/admin/security">Consultar auditoría</Link></div>}
    {mutation.operationId && <OperationReview key={mutation.operationId} id={mutation.operationId} observe={mutation.observeOperation} />}
    {mutation.phase === 'completed' && <button className={button} type="button" onClick={refresh}>Consultar acceso tras la operación</button>}
  </div>;
}
function OperationReview({ id, observe }: { id: string; observe: (value: AdminOperation) => void }) {
  const read = useAdminRead<AdminOperation>('/api/internal/admin/operations/' + id);
  useEffect(() => { if (read.data) observe(read.data.data); }, [read.data, observe]);
  return <div className="space-y-2 border-t border-zinc-200 pt-3 text-sm dark:border-zinc-800">
    <h4 className="font-semibold">Comprobación de la operación</h4>
    {read.loading ? <p role="status">Consultando resultado registrado…</p> : read.error || !read.data ? <p role="alert">No se ha podido comprobar el resultado registrado.</p> : <><p>Estado registrado: {ADMIN_OPERATION_LABELS[read.data.data.status]}.</p><p>Última confirmación: {date(read.data.data.completedAt)}.</p></>}
    <button className={button} type="button" disabled={read.loading} onClick={read.reload}>Volver a consultar resultado</button>
  </div>;
}