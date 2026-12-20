'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useAuth } from '@/context/AuthContext';

/** UI hint only. Every protected API independently verifies the current role. */
export function useAdminAccess() {
  const { user, loading, getToken } = useAuth();
  const uid = user?.uid;
  const tokenGetter = useRef(getToken);
  useEffect(() => { tokenGetter.current = getToken; }, [getToken]);
  const [state, setState] = useState<{ uid?: string; admin: boolean; pending: boolean; status?: number }>({ admin: false, pending: true });
  const generation = useRef(0);
  const frozen = useRef(false);
  const invalidate = useCallback(() => { ++generation.current; }, []);
  const verify = useCallback(async () => {
    const attempt = ++generation.current;
    if (!uid || loading || frozen.current) return;
    try {
      const token = await tokenGetter.current();
      if (attempt !== generation.current) return;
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
  const check = useCallback(() => {
    // Focus revalidation must not unmount the same verified user's working form.
    // This is a UI hint: every API still checks current authority before any effect.
    // A denial/outage replaces this state, and UID/logout never reuse its permission.
    setState(current => current.uid === uid && current.admin
      ? current
      : { uid, admin: false, pending: Boolean(uid) || loading });
    return verify();
  }, [uid, loading, verify]);
  useEffect(() => {
    void verify();
    const deny = () => { invalidate(); setState({ uid, admin: false, pending: false, status: 403 }); };
    const focus = () => { void check(); };
    // A cached document can outlive the session in another tab. Unmount its
    // private subtree synchronously before the browser freezes the document.
    const clearForHistory = () => {
      invalidate();
      flushSync(() => setState({ uid, admin: false, pending: Boolean(uid) || loading }));
    };
    const hide = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      frozen.current = true;
      clearForHistory();
    };
    const restore = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      frozen.current = false;
      clearForHistory();
      void verify();
    };
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', restore);
    window.addEventListener('focus', focus);
    window.addEventListener('verity:admin-access-denied', deny);
    return () => {
      invalidate();
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', restore);
      window.removeEventListener('focus', focus);
      window.removeEventListener('verity:admin-access-denied', deny);
    };
  }, [check, verify, uid, loading, invalidate]);
  return { isAdmin: Boolean(!loading && uid && state.uid === uid && state.admin),
    pending: loading || (Boolean(uid) && (state.uid !== uid || state.pending)),
    status: state.uid === uid ? state.status : undefined, recheck: check };
}
