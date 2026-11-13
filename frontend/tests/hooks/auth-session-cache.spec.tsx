import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { User } from 'firebase/auth';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const sdk = vi.hoisted(() => ({ auth: { currentUser: null as User | null }, listener: null as ((user: User | null) => void) | null, signOut: vi.fn() }));
vi.mock('@/lib/firebase', () => ({ auth: sdk.auth, authReady: Promise.resolve() }));
vi.mock('firebase/auth', () => ({ onAuthStateChanged: (_auth: unknown, listener: (user: User | null) => void) => { sdk.listener = listener; return vi.fn(); }, signOut: sdk.signOut }));
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { useProfileFormStore } from '@/stores/profile-form.store';
const clients: QueryClient[] = [];
function account(uid: string, getIdToken = vi.fn().mockResolvedValue('token-' + uid)) { return { uid, getIdToken } as unknown as User; }
function setup() { const client = new QueryClient(); clients.push(client); const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}><AuthProvider>{children}</AuthProvider></QueryClientProvider>;return { client, ...renderHook(() => useAuth(), { wrapper }) }; }
async function change(user: User | null) { await waitFor(() => expect(sdk.listener).not.toBeNull()); act(() => { sdk.auth.currentUser=user; sdk.listener!(user); }); }
beforeEach(() => { vi.clearAllMocks(); sdk.listener=null; sdk.auth.currentUser=null;localStorage.clear(); });
afterEach(() => { clients.splice(0).forEach(client => client.clear()); });
it('removes all private queries on identity changes while preserving public anonymous lists', async () => {
 const { client, result } = setup(); await change(account('A'));expect(result.current.user?.uid).toBe('A');
 useProfileFormStore.getState().setInitialState({ name: 'Private A', location: 'Private location' });
 client.setQueryData(['article','one','A'],{private:true});client.setQueryData(['ai-usage','A','overview'],{private:true});client.setQueryData(['news','general',20,0,'anon'],{public:true});localStorage.setItem('verity-news-query-cache','legacy-private');
 await change(account('B')); expect(useProfileFormStore.getState().name).toBe('');expect(useProfileFormStore.getState().location).toBe('');expect(client.getQueryData(['article','one','A'])).toBeUndefined();expect(client.getQueryData(['ai-usage','A','overview'])).toBeUndefined();expect(client.getQueryData(['news','general',20,0,'anon'])).toEqual({public:true});expect(localStorage.getItem('verity-news-query-cache')).toBeNull();
});
it('cancels a pending private query and does not repopulate it from a late result', async () => {
 const { client }=setup();await change(account('A'));let resolve!: (value: unknown) => void;const pending=client.fetchQuery({queryKey:['profile','A'],queryFn:()=>new Promise(r=>{resolve=r;})}).catch(()=>null);
 await change(null);resolve({private:true});await pending;expect(client.getQueryData(['profile','A'])).toBeUndefined();
});
it('does not return an old account token that resolves after a new account takes over', async () => {
 let resolve!: (value: string) => void;const { result }=setup();await change(account('A',vi.fn(()=>new Promise<string>(r=>{resolve=r;}))));const token=result.current.getToken();await change(account('B'));resolve('old-token-A');await expect(token).resolves.toBeNull();
});
it('purges private cache before awaiting the Firebase sign-out promise', async () => {
 const { client,result }=setup();await change(account('A'));client.setQueryData(['profile','A'],{private:true});let finish!:()=>void;sdk.signOut.mockImplementation(()=>new Promise<void>(r=>{finish=r;}));let logout!:Promise<void>;act(()=>{logout=result.current.logout();});expect(client.getQueryData(['profile','A'])).toBeUndefined();await act(async()=>{finish();await logout;});
});
