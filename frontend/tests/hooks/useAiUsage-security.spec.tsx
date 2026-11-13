import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, it, expect, vi } from 'vitest';
import type { ReactNode } from 'react';
import { useAiUsageRuns } from '@/hooks/useAiUsage';
const auth = vi.hoisted(() => ({user:{uid:'a'} as {uid:string} | null,getToken:vi.fn()}));
const api = vi.hoisted(() => ({runs:vi.fn()}));
vi.mock('@/context/AuthContext', () => ({useAuth:() => auth}));
vi.mock('@/lib/ai-usage.api', () => ({fetchAiUsageRuns:api.runs,fetchAiUsageOverview:vi.fn(),
  fetchAiUsagePrompts:vi.fn(),fetchAiUsageComparison:vi.fn()}));
let client: QueryClient;
beforeEach(() => {
  auth.user={uid:'a'};auth.getToken.mockResolvedValue('token-a');api.runs.mockReset();
  client=new QueryClient({defaultOptions:{queries:{retry:false}}});
});
afterEach(() => client.clear());
function wrapper({children}:{children:ReactNode}) {return <QueryClientProvider client={client}>{children}</QueryClientProvider>;}
it('does not expose another account cached runs when identity changes', async () => {
  api.runs.mockResolvedValue({sources:[],data:{total:1,runs:[{id:'private-run-a'}]}});
  const {result,rerender}=renderHook(() => useAiUsageRuns({limit:20},auth.user?.uid==='a'),{wrapper});
  await waitFor(() => expect(result.current.data?.data.total).toBe(1));
  auth.user={uid:'b'};rerender();
  expect(result.current.data).toBeUndefined();
  expect(api.runs).toHaveBeenCalledTimes(1);
  auth.user=null;rerender();expect(result.current.data).toBeUndefined();
});
it('never fetches private data without an authenticated identity', async () => {
  auth.user=null;
  const {result}=renderHook(() => useAiUsageRuns({limit:20},true),{wrapper});
  expect(result.current.fetchStatus).toBe('idle');
  expect(api.runs).not.toHaveBeenCalled();
});
