import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { NewsResponse } from '@/lib/api';
import { canRefreshNews, ensureFreshNews, type NewsFreshness } from '@/lib/news-freshness';

interface ReaderFreshnessParams {
  category: string;
  identity: string;
  enabled: boolean;
  firstPage?: NewsResponse;
  refetch: () => Promise<unknown>;
}
interface CheckState {
  scope: string;
  startedAt: number;
  hadRows: boolean;
  result: NewsFreshness | null;
}
const unavailable = (category: string): NewsFreshness => ({ category, status: 'unavailable', newArticles: 0, checkedAt: null, retryAfterSeconds: 30 });

/** A GET preserves the acknowledgement owned by this exact reader/category query. */
export function preserveAppliedFreshness(response: NewsResponse, previous?: NewsResponse): NewsResponse {
  return previous?.freshnessAppliedAt ? { ...response, freshness: previous.freshness, freshnessAppliedAt: previous.freshnessAppliedAt } : response;
}

/** A visit checks sources once, after the saved list exists; checking never reorders a populated list. */
export function useReaderFreshness({ category, identity, enabled, firstPage, refetch }: ReaderFreshnessParams) {
  const scope = JSON.stringify([category, identity]);
  const eligible = enabled && canRefreshNews(category);
  const hasFirstPage = firstPage !== undefined;
  const latestScope = useRef(scope);
  const latestPage = useRef(firstPage);
  const latestRefetch = useRef(refetch);
  useLayoutEffect(() => {
    latestScope.current = scope;
    latestPage.current = firstPage;
    latestRefetch.current = refetch;
  }, [scope, firstPage, refetch]);
  const [check, setCheck] = useState<CheckState>();
  // Reset completed work when its visit ends, rather than mirroring props in an effect.
  if (check && (check.scope !== scope || !eligible || !hasFirstPage)) setCheck(undefined);

  useEffect(() => {
    if (!eligible || !hasFirstPage) return;
    let active = true;
    const startedAt = Date.now();
    const hadRows = (latestPage.current?.data.length ?? 0) > 0;
    void (async () => {
      let result: NewsFreshness | null;
      try {
        result = await ensureFreshNews(category);
        if (!active || latestScope.current !== scope) return;
        if (result && ['updated', 'cached'].includes(result.status) && latestPage.current?.data.length === 0) {
          await latestRefetch.current();
        }
      } catch { result = unavailable(category); }
      if (!active || latestScope.current !== scope) return;
      setCheck(previous => active && latestScope.current === scope ? { scope, startedAt, hadRows, result } : previous);
    })();
    return () => { active = false; };
  }, [scope, category, eligible, hasFirstPage]);

  const current = check?.scope === scope ? check : undefined;
  const wasApplied = !!current && (firstPage?.freshnessAppliedAt ?? 0) >= current.startedAt;
  const result = wasApplied ? firstPage?.freshness : current?.result;
  return {
    isCheckingFreshness: eligible && hasFirstPage && current === undefined,
    hasFreshNews: eligible && !!current?.hadRows && !wasApplied && current?.result?.status === 'updated' && current.result.newArticles > 0,
    freshnessUnavailable: eligible && !!current && !!result && ['unavailable', 'disabled'].includes(result.status),
  };
}
