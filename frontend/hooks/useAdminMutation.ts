'use client';

import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useAdminArea } from '@/components/admin/admin-context';
import type { AdminEnvelope } from '@/lib/admin/types';
import type { AdminMutationRequest, AdminOperation } from '@/lib/admin/access-types';

type Phase = 'idle' | 'submitting' | 'completed' | 'pending' | 'failed' | 'uncertain';
interface MutationState { scope: string; phase: Phase; operation: AdminOperation | null; error: string | null; code?: string; operationId?: string }
interface Attempt { key: string; fingerprint: string; uid: string; operation: AdminOperation | null; operationId?: string }
const ERROR_TEXT: Record<string, string> = {
  ORIGIN_MISMATCH: 'No se ha podido validar la dirección de esta página. Abre Verity desde su dirección habitual, recarga y revisa el cambio antes de volver a guardar.',
  REAUTH_REQUIRED: 'Vuelve a iniciar sesión para confirmar esta operación. Renovar el token no sustituye un nuevo inicio de sesión.',
  MFA_REQUIRED: 'La delegación administrativa requiere un segundo factor TOTP verificado. Entrar con Google no lo acredita por sí solo.',
  VERSION_CONFLICT: 'Los datos han cambiado. Consulta de nuevo el acceso antes de preparar otro cambio.',
  IDEMPOTENCY_CONFLICT: 'La referencia de este intento ya se usó con otros datos. Consulta su resultado antes de continuar.',
  OWNER_PROTECTED: 'Esta cuenta está protegida como propietaria y no puede modificarse desde este formulario.',
  CAPABILITY_REQUIRED: 'Tu cuenta no tiene permiso para esta operación. Puedes seguir consultando los datos.',
  IDENTITY_INVALID: 'La sesión ya no es válida. Vuelve a iniciar sesión.',
  VALIDATION_ERROR: 'Revisa el motivo, las fechas y los campos de la operación.',
  NOT_FOUND: 'El usuario o su perfil ya no está disponible. Consulta de nuevo la lista.',
  COORDINATION_UNAVAILABLE: 'Las escrituras están bloqueadas hasta comprobar el resultado de una operación anterior.',
  AUDIT_UNAVAILABLE: 'No se pudo asegurar el registro de la operación. Consulta su estado antes de repetirla.',
};
function canonical(value: unknown): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical((value as Record<string, unknown>)[key])).join(',') + '}';
  throw new Error('Unsupported request');
}
function operation(value: unknown): AdminOperation | null {
  if (!value || typeof value !== 'object') return null;
  const body = value as Partial<AdminEnvelope<AdminOperation>>;
  if (body.success !== true || body.meta?.schemaVersion !== 'verity-admin/v1' || !body.data) return null;
  const data = body.data;
  if (typeof data.id !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(data.id) || !['PENDING', 'COMPLETED', 'FAILED', 'PARTIAL', 'RECONCILIATION_REQUIRED'].includes(data.status)) return null;
  return data;
}
/** An explicit click dispatches once. Retry of the same payload keeps its original idempotency key. */
export function useAdminMutation() {
  const { user, getToken } = useAuth();
  const { uid, allowed } = useAdminArea();
  const scope = user?.uid ?? '';
  const permitted = Boolean(scope) && allowed && uid === scope;
  const [state, setState] = useState<MutationState | null>(null);
  const generation = useRef(0), busy = useRef(false), controller = useRef<AbortController | null>(null);
  const attempts = useRef<Attempt[]>([]), tokenGetter = useRef(getToken), currentIdentity = useRef({ scope, permitted });
  useLayoutEffect(() => { tokenGetter.current = getToken; });
  const invalidate = useCallback(() => { ++generation.current; controller.current?.abort(); }, []);
  useLayoutEffect(() => {
    currentIdentity.current = { scope, permitted }; invalidate(); busy.current = false; attempts.current = [];
    return invalidate;
  }, [scope, permitted, invalidate]);
  const submit = useCallback(async (input: AdminMutationRequest): Promise<AdminOperation | null> => {
    if (!permitted || busy.current) return null;
    if (!input.uid || input.uid.length > 128 || /[\u0000-\u001f\u007f]/.test(input.uid) || input.uid === '.' || input.uid === '..' || !['access', 'status', 'revoke-sessions', 'administration'].includes(input.action)) {
      setState({ scope, phase: 'failed', operation: null, error: 'Operación administrativa no admitida.' }); return null;
    }
    let body: string;
    try { body = canonical(input.payload); } catch { setState({ scope, phase: 'failed', operation: null, error: 'Los datos de la operación no son válidos.' }); return null; }
    const resource = '/api/internal/admin/users/' + encodeURIComponent(input.uid) + '/' + input.action;
    const fingerprint = resource + ':' + body;
    let attempt = attempts.current.find(item => item.fingerprint === fingerprint);
    if (!attempt) { attempt = { key: crypto.randomUUID(), fingerprint, uid: input.uid, operation: null }; attempts.current = [...attempts.current.slice(-7), attempt]; }
    if (attempt.operation) {
      const value = attempt.operation;
      setState({ scope, phase: value.status === 'COMPLETED' ? 'completed' : value.status === 'PENDING' ? 'pending' : value.status === 'FAILED' ? 'failed' : 'uncertain', operation: value, error: null }); return value;
    }
    busy.current = true; const active = ++generation.current, abort = new AbortController(); controller.current = abort;
    const current = () => generation.current === active && !abort.signal.aborted && currentIdentity.current.scope === scope && currentIdentity.current.permitted;
    setState({ scope, phase: 'submitting', operation: null, error: null });
    const timeout = setTimeout(() => { if (current()) { setState({ scope, phase: 'uncertain', operation: null, error: 'No se ha podido confirmar el resultado. Consulta la auditoría antes de repetir; el mismo intento conservará su referencia.' }); busy.current = false; abort.abort(); } }, 25_000);
    try {
      const token = await tokenGetter.current(); if (!current()) return null;
      if (!token) { window.dispatchEvent(new Event('verity:admin-access-denied')); setState({ scope, phase: 'failed', operation: null, error: ERROR_TEXT.IDENTITY_INVALID, code: 'IDENTITY_INVALID' }); return null; }
      const response = await fetch(resource, { method: input.action === 'access' ? 'PATCH' : 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'Idempotency-Key': attempt.key }, body, cache: 'no-store', redirect: 'error', signal: abort.signal });
      if (!current()) return null;
      const result: unknown = await response.json(); if (!current()) return null;
      if (!response.ok) {
        const rawCode = result && typeof result === 'object' && 'error' in result && result.error && typeof result.error === 'object' && 'code' in result.error ? result.error.code : null;
        const detail = result && typeof result === 'object' && 'error' in result && result.error && typeof result.error === 'object' ? result.error as Record<string, unknown> : null;
        const operationId = typeof detail?.operationId === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(detail.operationId) ? detail.operationId : undefined;
        if (operationId) attempt.operationId = operationId;
        const code = typeof rawCode === 'string' && Object.hasOwn(ERROR_TEXT, rawCode) ? rawCode : undefined;
        if (response.status === 401 || response.status === 403 && !['REAUTH_REQUIRED', 'MFA_REQUIRED', 'ORIGIN_MISMATCH'].includes(code ?? '')) window.dispatchEvent(new Event('verity:admin-access-denied'));
        setState({ scope, phase: response.status >= 500 ? 'uncertain' : 'failed', operation: null, code, operationId, error: code ? ERROR_TEXT[code] : response.status >= 500 ? 'No se ha podido confirmar el resultado. Consulta la auditoría antes de repetir la operación.' : 'La operación no ha sido aceptada. Consulta de nuevo los datos y permisos.' }); return null;
      }
      const value = operation(result); if (!value || value.actorUid !== scope || value.targetUid !== input.uid) throw new Error('Invalid operation response');
      attempt.operation = value;
      setState({ scope, phase: value.status === 'COMPLETED' ? 'completed' : value.status === 'PENDING' ? 'pending' : value.status === 'FAILED' ? 'failed' : 'uncertain', operation: value, error: null });
      return value;
    } catch { if (current()) setState({ scope, phase: 'uncertain', operation: null, error: 'No se ha podido confirmar el resultado. Consulta la auditoría antes de repetir; el mismo intento conservará su referencia.' }); return null; }
    finally { clearTimeout(timeout); if (generation.current === active) busy.current = false; }
  }, [permitted, scope]);
  const observeOperation = useCallback((value: AdminOperation) => {
    if (!permitted || currentIdentity.current.scope !== scope || !currentIdentity.current.permitted || value.actorUid !== scope) return;
    const attempt = attempts.current.find(item => item.uid === value.targetUid && (item.operation?.id === value.id || item.operationId === value.id));
    if (!attempt) return;
    attempt.operation = value;
    setState(current => current?.scope === scope && (current.operation?.id === value.id || current.operationId === value.id)
      ? { scope, phase: value.status === 'COMPLETED' ? 'completed' : value.status === 'PENDING' ? 'pending' : value.status === 'FAILED' ? 'failed' : 'uncertain', operation: value, error: null }
      : current);
  }, [permitted, scope]);
  const visible = permitted && state?.scope === scope ? state : null;
  return { phase: visible?.phase ?? 'idle', operation: visible?.operation ?? null, error: visible?.error ?? null, code: visible?.code, operationId: visible?.operation?.id ?? visible?.operationId, submit, observeOperation };
}