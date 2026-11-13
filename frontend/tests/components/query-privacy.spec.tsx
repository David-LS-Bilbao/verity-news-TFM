import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { dehydrate, QueryClient } from '@tanstack/react-query';
const capture = vi.hoisted(() => ({ client: null as QueryClient | null, options: {} as Record<string, unknown> }));
vi.mock('next/dynamic', () => ({ default: () => () => null }));
vi.mock('@tanstack/react-query-persist-client', () => ({ PersistQueryClientProvider: ({ client, persistOptions, children }: { client: QueryClient; persistOptions: Record<string, unknown>; children: React.ReactNode }) => { capture.client = client; capture.options = persistOptions; return children; } }));
import { QueryProvider } from '@/components/providers/query-provider';
beforeEach(() => { localStorage.clear(); capture.client = null; capture.options = {}; });
describe('query storage allows public data only', () => {
 it('never serializes admin, profile, favorites, article or personalized news while queries are mounted', () => {
  localStorage.setItem('verity-news-query-cache', 'unsafe-legacy-snapshot'); render(<QueryProvider>child</QueryProvider>);
  const client = capture.client!;
  for (const key of [['ai-usage','A','overview'],['profile','A'],['article','id','A'],['news','favorites',20,0,'A'],['news','general',20,0,'A']]) client.setQueryData(key,{privateMarker:true});
  client.setQueryData(['news','general',20,0,'anon'],{publicMarker:true});
  const paused = client.getMutationCache().build<unknown, Error, { privateMarker: boolean }, unknown>(client, { mutationKey: ['profile-update'] });
  paused.state.isPaused = true; paused.state.variables = { privateMarker: true };
  const snapshot=dehydrate(client,capture.options.dehydrateOptions as Parameters<typeof dehydrate>[1]);
  expect(snapshot.mutations).toHaveLength(0);expect(snapshot.queries).toHaveLength(1);expect(snapshot.queries[0].queryKey).toEqual(['news','general',20,0,'anon']);
  expect(JSON.stringify(snapshot)).not.toContain('privateMarker');expect(localStorage.getItem('verity-news-query-cache')).toBeNull();client.clear();
 });
});
