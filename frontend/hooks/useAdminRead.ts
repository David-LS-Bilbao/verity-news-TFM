'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useAdminArea, type AdminReadState } from '@/components/admin/admin-context';
import type { AdminEnvelope } from '@/lib/admin/types';

interface ReadResult<T> {
  scope: string;
  data: AdminEnvelope<T> | null;
  loading: boolean;
  error: string | null;
  status?: number;
}

function isAdminReadResource(resource: string): boolean {
  if (!resource.startsWith('/api/internal/admin/') || /[\u0000-\u0020\u007f#]/.test(resource)) return false;
  const [pathname, query, extra] = resource.split('?');
  if (extra !== undefined) return false;
  const fixed = /^\/api\/internal\/admin\/(?:overview|users|access-policies|sources|configuration|authority|operational-policy|audit|feed-management\/(?:verity|mba))$/;
  const user = /^\/api\/internal\/admin\/users\/([^/]+)\/access$/.exec(pathname);
  const work = /^\/api\/internal\/admin\/operations\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(pathname);
  if (!fixed.test(pathname) && !user && !work) return false;
  if (user) {
    try { const uid = decodeURIComponent(user[1]); if (!uid || uid.length > 128 || /[\u0000-\u001f\u007f]/.test(uid) || uid === '.' || uid === '..') return false; } catch { return false; }
  }
  if (query !== undefined) {
    if (!pathname.endsWith('/users') && !pathname.endsWith('/audit')) return false;
    const params = new URLSearchParams(query);
    for (const key of params.keys()) if (!['limit', 'cursor'].includes(key) || params.getAll(key).length !== 1) return false;
  }
  return true;
}
/** Private memory only. Identity, access and request generation fence every response. */
export function useAdminRead<T>(resource: string): AdminReadState<T> {
  const { user, getToken } = useAuth();
  const { allowed, uid } = useAdminArea();
  const actualUid = user?.uid;
  const permitted = allowed && Boolean(uid) && actualUid === uid;
  const [revision, setRevision] = useState(0);
  const scope = JSON.stringify([actualUid ?? null, resource, revision]);
  const validResource = isAdminReadResource(resource);
  const requestAllowed = permitted && validResource;
  const [result, setResult] = useState<ReadResult<T> | null>(null);
  const sequence = useRef(0);
  const tokenGetter = useRef(getToken);
  useLayoutEffect(() => { tokenGetter.current = getToken; }, [getToken]);
  useLayoutEffect(() => {
    ++sequence.current;
  }, [scope, requestAllowed]);
  const reload = useCallback(() => setRevision(value => value + 1), []);

  useEffect(() => {
    if (!requestAllowed) return;
    const generation = ++sequence.current;
    const controller = new AbortController();
    const current = () => !controller.signal.aborted && generation === sequence.current;
    const timeout = setTimeout(() => {
      if (current()) {
        setResult({ scope, data: null, loading: false, error: 'La consulta ha tardado demasiado. Puedes volver a intentarlo.' });
        controller.abort();
      }
    }, 25000);
    void (async () => {
      try {
        const token = await tokenGetter.current();
        if (!current()) return;
        if (!token) {
          window.dispatchEvent(new Event('verity:admin-access-denied'));
          throw new Error('AUTH');
        }
        const response = await fetch(resource, {
          method: 'GET', headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store', signal: controller.signal,
        });
        if (!current()) return;
        if (response.status === 401 || response.status === 403) {
          setResult({ scope, data: null, loading: false, error: 'La sesión ya no autoriza esta consulta.', status: response.status });
          window.dispatchEvent(new Event('verity:admin-access-denied'));
          return;
        }
        if (!response.ok) {
          setResult({ scope, data: null, loading: false, error: 'No se pudieron consultar estos datos. Puedes volver a intentarlo.', status: response.status });
          return;
        }
        const body: unknown = await response.json();
        if (!current()) return;
        if (!body || typeof body !== 'object' || !('success' in body) || body.success !== true ||
            !('data' in body) || !body.data || typeof body.data !== 'object' ||
            !('meta' in body) || !body.meta || typeof body.meta !== 'object' ||
            !('schemaVersion' in body.meta) || body.meta.schemaVersion !== 'verity-admin/v1') throw new Error('FORMAT');
        setResult({ scope, data: body as AdminEnvelope<T>, loading: false, error: null });
      } catch {
        if (current()) setResult({ scope, data: null, loading: false, error: 'No se pudieron consultar estos datos. Puedes volver a intentarlo.' });
      }
    })().finally(() => clearTimeout(timeout));
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [scope, resource, requestAllowed]);

  const visible = requestAllowed && result?.scope === scope ? result : null;
  return {
    data: visible?.data ?? null,
    loading: requestAllowed && (!visible || visible.loading),
    error: permitted && !validResource ? 'Consulta administrativa no admitida.' : visible?.error ?? null,
    status: visible?.status,
    reload,
  };
}
