import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
const route = vi.hoisted(() => ({ pathname: '/medios' }));
vi.mock('next/navigation', () => ({ usePathname: () => route.pathname }));
import { AutoIngestProvider } from '@/components/providers/auto-ingest-provider';
describe('reader navigation has no ingestion side effects', () => {
  afterEach(() => vi.unstubAllGlobals());
  beforeEach(() => { localStorage.clear(); vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true })); });
  it.each(['/medios','/medios/123'])('does not dispatch ingestion or change session timestamp on %s', (pathname) => {
    route.pathname = pathname;
    render(<AutoIngestProvider>Reader</AutoIngestProvider>);
    expect(fetch).not.toHaveBeenCalled();
    expect(localStorage.getItem('verity-news-last-visit')).toBeNull();
  });
  it('preserves normal ingestion when the reader returns to news', () => {
    route.pathname = '/medios';
    const view = render(<AutoIngestProvider>Reader</AutoIngestProvider>);
    expect(fetch).not.toHaveBeenCalled();
    route.pathname = '/'; view.rerender(<AutoIngestProvider>News</AutoIngestProvider>);
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/api/ingest/trigger'), expect.objectContaining({ method: 'POST' }));
  });
});
