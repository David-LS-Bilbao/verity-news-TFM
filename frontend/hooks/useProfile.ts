/** Profile state is scoped to the active Firebase UID and request generation. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { getUserProfile, updateUserProfile } from '@/lib/profile.api';
import type { UserProfile, UpdateProfileDTO } from '@/lib/profile.api';
import { useRetryWithToast } from '@/hooks/useRetryWithToast';
import { toast } from 'sonner';
interface AuthUser { uid: string; email?: string | null; }
interface ProfileState { request: number; uid: string | null; profile: UserProfile | null; token: string; status: 'idle' | 'loading' | 'ready' | 'error'; error: string | null; }
const emptyState: ProfileState = { request: 0, uid: null, profile: null, token: '', status: 'idle', error: null };
export function useProfile(user: AuthUser | null, authLoading: boolean, getToken: (forceRefresh?: boolean) => Promise<string | null>) {
  const uid = user?.uid ?? null;
  const { retryWithTokenRefresh } = useRetryWithToast();
  const callbacks = useRef({ retryWithTokenRefresh, getToken });
  const generation = useRef(0);
  const activeUid = useRef<string | null>(null);
  const [state, setState] = useState<ProfileState>(emptyState);
  const [savingRequest, setSavingRequest] = useState<{ uid: string; request: number } | null>(null);
  useEffect(() => { callbacks.current = { retryWithTokenRefresh, getToken }; }, [retryWithTokenRefresh, getToken]);
  const load = useCallback(async () => {
    const request = ++generation.current;
    activeUid.current = uid;
    if (authLoading || !uid) return;
    let token = '';
    const current = () => generation.current === request && activeUid.current === uid;
    try {
      const data = await callbacks.current.retryWithTokenRefresh(async (value) => {
        if (!current()) throw new Error('Session changed');
        token = value;
        return getUserProfile(value);
      }, 'Error al cargar el perfil', current);
      if (!current()) return;
      setState({ request, uid, profile: data || null, token, status: data ? 'ready' : 'error', error: data ? null : 'No se pudo cargar el perfil.' });
    } catch {
      if (current()) setState({ request, uid, profile: null, token: '', status: 'error', error: 'No se pudo cargar el perfil.' });
    }
  }, [uid, authLoading]);
  useEffect(() => {
    void load();
    return () => { activeUid.current = null; };
  }, [load]);
  const reload = useCallback(() => {
    setSavingRequest(null);
    setState({ request: -1, uid, profile: null, token: '', status: 'loading', error: null });
    return load();
  }, [load, uid]);
  const belongsToCurrentUser = !authLoading && state.uid === uid;
  const save = async (updates: UpdateProfileDTO) => {
    if (!uid || !belongsToCurrentUser || !state.profile) return;
    const request = generation.current;
    const current = () => generation.current === request && activeUid.current === uid;
    setSavingRequest({ uid, request });
    try {
      const token = await callbacks.current.getToken();
      if (!current()) return;
      if (!token) { toast.error('No se pudo obtener el token de autenticaci\u00f3n'); return; }
      const updated = await updateUserProfile(token, updates);
      if (!current()) return;
      setState({ request, uid, profile: updated, token, status: 'ready', error: null });
      toast.success('Perfil actualizado correctamente');
    } catch {
      if (current()) toast.error('Error al actualizar el perfil');
    } finally { if (current()) setSavingRequest(null); }
  };
  return {
    profile: belongsToCurrentUser ? state.profile : null,
    loading: authLoading || (uid !== null && (!belongsToCurrentUser || state.status === 'loading')),
    saving: belongsToCurrentUser && savingRequest?.uid === uid && savingRequest.request === state.request,
    authToken: belongsToCurrentUser ? state.token : '',
    error: belongsToCurrentUser ? state.error : null,
    reload,
    save,
  };
}
