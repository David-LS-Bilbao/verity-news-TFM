'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useAdminArea } from '@/components/admin/admin-context';
import { feedResource, type FeedDomain, type FeedManagementRequest, type FeedOperation } from '@/lib/admin/feed-management';

const messages: Record<string, string> = {
  VERSION_CONFLICT: 'Se ha actualizado el catálogo. Vuelve a consultarlo antes de preparar el cambio.',
  IDEMPOTENCY_CONFLICT: 'Esta referencia ya se utilizó para otro cambio. Consulta la auditoría.',
  ORIGIN_MISMATCH: 'No se pudo validar la dirección de Verity. Abre de nuevo la aplicación desde su dirección habitual.',
  CAPABILITY_REQUIRED: 'Tu cuenta ya no puede ejecutar esta operación.',
  VALIDATION_ERROR: 'Comprueba los datos, el motivo y la dirección pública de la fuente.',
  NOT_FOUND: 'El recurso ya no está disponible. Actualiza el catálogo.',
  DUPLICATE_FEED: 'Esta fuente ya figura en el catálogo. Busca la referencia existente para editarla.',
  DUPLICATE_OUTLET: 'Ya existe un medio con esos datos. Comprueba los medios del país seleccionado.',
  FEED_PAUSED: 'Esta fuente está en pausa. Actívala antes de solicitar una sincronización.',
  OPERATION_IN_PROGRESS: 'Hay una operación en curso. Consulta el historial antes de intentarlo de nuevo.',
  CATALOG_LIMIT: 'Se ha alcanzado el límite del catálogo. No se pueden añadir más registros.',
  LOCAL_STORAGE_BLOCKED: 'La ingesta está bloqueada por el control de espacio. Consulta Sistema y datos.',
  RECONCILIATION_REQUIRED: 'El resultado requiere comprobación. Revisa la auditoría antes de repetir la operación.',
  RATE_LIMITED: 'Se ha alcanzado el límite de solicitudes. Espera antes de volver a intentarlo.',
  COORDINATION_UNAVAILABLE: 'Otra operación impide realizar el cambio. Consulta la auditoría antes de repetirlo.',
  AUDIT_UNAVAILABLE: 'No se pudo verificar el registro de la operación. Consulta la auditoría.',
};
const uncertain = 'No se pudo confirmar el resultado. Consulta la auditoría antes de repetir la operación. Un reintento idéntico conservará su referencia.';

function isResult(value: unknown, uid: string): value is FeedOperation {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<FeedOperation>;
  return typeof item.id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(item.id)
    && item.actorUid === uid && ['COMPLETED', 'FAILED', 'PENDING', 'PARTIAL'].includes(item.status ?? '');
}

/** One explicit submission at a time. Never automatically repeat a sync on a lost response. */
export function useFeedMutation(domain: FeedDomain) {
  const { user, getToken } = useAuth();
  const { allowed, uid } = useAdminArea();
  const actor = allowed && uid && uid === user?.uid ? uid : null;
  const attempts = useRef(new Map<string, string>());
  const inFlight = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useLayoutEffect(() => {
    const keys = attempts.current;
    return () => {
      keys.clear();
      inFlight.current?.abort();
      inFlight.current = null;
    };
  }, [actor, domain]);

  async function submit(request: FeedManagementRequest): Promise<FeedOperation | null> {
    if (!actor || inFlight.current) return null;
    const body = JSON.stringify(request);
    const key = attempts.current.get(body) ?? crypto.randomUUID();
    attempts.current.set(body, key);
    const controller = new AbortController();
    inFlight.current = controller;
    setBusy(true);
    setError(null);
    const current = () => inFlight.current === controller;
    const timer = setTimeout(() => {
      if (current()) {
        controller.abort();
        setBusy(false);
        setError(uncertain);
        inFlight.current = null;
      }
    }, 35_000);
    try {
      const token = await getToken();
      if (!current()) return null;
      if (!token) {
        window.dispatchEvent(new Event('verity:admin-access-denied'));
        return null;
      }
      const response = await fetch(feedResource(domain), {
        method: 'POST', cache: 'no-store', redirect: 'error', body, signal: controller.signal,
        headers: { Authorization: 'Bearer ' + token, 'Idempotency-Key': key, 'Content-Type': 'application/json' },
      });
      if (!current()) return null;
      const result = await response.json().catch(() => null);
      if (!current()) return null;
      if (!response.ok) {
        const code = result?.error?.code;
        if (response.status === 401 || response.status === 403 && code !== 'ORIGIN_MISMATCH') {
          window.dispatchEvent(new Event('verity:admin-access-denied'));
        }
        setError(typeof code === 'string' && Object.hasOwn(messages, code) ? messages[code] :
          response.status >= 500 ? uncertain : 'No se pudo realizar la operación. Revisa los datos y vuelve a consultar el catálogo.');
        return null;
      }
      if (result?.success !== true || result.meta?.schemaVersion !== 'verity-admin/v1' || !isResult(result.data, actor)) {
        setError(uncertain);
        return null;
      }
      if (result.data.status === 'COMPLETED' || result.data.status === 'FAILED') attempts.current.delete(body);
      return result.data;
    } catch {
      if (current()) setError(uncertain);
      return null;
    } finally {
      clearTimeout(timer);
      if (current()) { inFlight.current = null; setBusy(false); }
    }
  }

  return { busy, error, submit, clearError: () => setError(null) };
}
