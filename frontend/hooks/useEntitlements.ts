/** Entitlements are keyed by the active UID and reject stale loads/redemptions. */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { UserEntitlements } from '@/lib/api';
import { EntitlementsAPIError, getEntitlements, redeemEntitlementCode } from '@/lib/entitlements.api';
import { toast } from 'sonner';
interface AuthUser { uid: string; email?: string | null; }
const DEFAULT_ENTITLEMENTS: UserEntitlements = { deepAnalysis: false };
const MAX_RETRIES = 2;
interface Snapshot { request: number; uid: string | null; entitlements: UserEntitlements; loading: boolean; }
export function useEntitlements(user: AuthUser | null, authLoading: boolean, getToken: (forceRefresh?: boolean) => Promise<string | null>) {
  const uid = user?.uid ?? null;
  const tokenGetter = useRef(getToken);
  const generation = useRef(0);
  const activeUid = useRef<string | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot>({ request: 0, uid: null, entitlements: DEFAULT_ENTITLEMENTS, loading: false });
  const [redemption, setRedemption] = useState<{ uid: string; request: number } | null>(null);
  const invalidate = useCallback(() => { activeUid.current = null; ++generation.current; }, []);
  useEffect(() => { tokenGetter.current = getToken; }, [getToken]);
  const load = useCallback(async () => {
    const request = ++generation.current; activeUid.current = uid;
    if (authLoading || !uid) return;
    const current = () => generation.current === request && activeUid.current === uid;
    let data = DEFAULT_ENTITLEMENTS;
    try {
      for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        const token = await tokenGetter.current(attempt > 0);
        if (!current()) return;
        if (!token) break;
        try { data = await getEntitlements(token); break; }
        catch (error) { if (!(error instanceof EntitlementsAPIError && error.statusCode === 401 && attempt < MAX_RETRIES - 1 && current())) throw error; }
      }
    } catch { data = DEFAULT_ENTITLEMENTS; }
    if (current()) setSnapshot({ request, uid, entitlements: data, loading: false });
  }, [uid, authLoading]);
  useEffect(() => { void load(); return invalidate; }, [load, invalidate]);
  const refetch = useCallback(() => {
    setSnapshot({ request: -1, uid, entitlements: DEFAULT_ENTITLEMENTS, loading: Boolean(uid) });
    return load();
  }, [uid, load]);
  const own = !authLoading && uid !== null && snapshot.uid === uid;
  const redeem = async (code: string): Promise<boolean> => {
    const normalizedCode = code.trim().toUpperCase();
    if (!normalizedCode || !uid || authLoading || (redemption?.uid === uid && redemption.request === snapshot.request)) return false;
    const request = generation.current;
    const current = () => generation.current === request && activeUid.current === uid;
    setRedemption({ uid, request });
    try {
      for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        const token = await tokenGetter.current(attempt > 0);
        if (!current()) return false;
        if (!token) { toast.error('Debes iniciar sesion para activar esta funcion'); return false; }
        try {
          const data = await redeemEntitlementCode(token, normalizedCode);
          if (!current()) return false;
          setSnapshot({ request, uid, entitlements: data, loading: false });
          toast.success('Analisis profundo activado'); return true;
        } catch (error) { if (!(error instanceof EntitlementsAPIError && error.statusCode === 401 && attempt < MAX_RETRIES - 1 && current())) throw error; }
      }
    } catch { if (current()) toast.error('Codigo no valido'); }
    finally { if (current()) setRedemption(null); }
    return false;
  };
  return { entitlements: own ? snapshot.entitlements : DEFAULT_ENTITLEMENTS,
    loading: authLoading || (uid !== null && (!own || snapshot.loading)),
    redeeming: own && redemption?.uid === uid && redemption.request === snapshot.request, redeem, refetch };
}
