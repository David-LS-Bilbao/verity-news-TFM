'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';

/** UI hint only. Every protected API independently verifies the current role. */
export function useAdminAccess() {
  const { user, loading, getToken } = useAuth();
  const uid = user?.uid;
  const tokenGetter = useRef(getToken);
  tokenGetter.current = getToken;
  const [state, setState] = useState<{ uid?: string; admin: boolean; pending: boolean; status?: number }>({ admin: false, pending: true });
  const generation = useRef(0);
  const check = useCallback(async () => {
    const attempt = ++generation.current;
    if (!uid || loading) {
      setState({ uid, admin: false, pending: loading });
      return;
    }
    // Hide old data while permission is being rechecked, including after focus.
    setState({ uid, admin: false, pending: true });
    try {
      const token = await tokenGetter.current();
      if (!token) throw new Error('No session');
      const response = await fetch('/api/internal/ai-usage/session', {
        headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      });
      const body = await response.json();
      if (attempt === generation.current) setState({ uid,
        admin: response.ok && body?.success === true && body?.data?.admin === true,
        pending: false, status: response.status });
    } catch {
      if (attempt === generation.current) setState({ uid, admin: false, pending: false, status: 503 });
    }
  }, [uid, loading]);
  useEffect(() => {
    void check();
    const deny = () => { ++generation.current; setState({ uid, admin: false, pending: false, status: 403 }); };
    const focus = () => { void check(); };
    window.addEventListener('focus', focus);
    window.addEventListener('verity:admin-access-denied', deny);
    return () => {
      ++generation.current;
      window.removeEventListener('focus', focus);
      window.removeEventListener('verity:admin-access-denied', deny);
    };
  }, [check, uid]);
  return { isAdmin: Boolean(uid && state.uid === uid && state.admin),
    pending: loading || (Boolean(uid) && state.uid !== uid) || state.pending,
    status: state.uid === uid ? state.status : undefined, recheck: check };
}
