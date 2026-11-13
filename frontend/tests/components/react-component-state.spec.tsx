import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GeneralChatDrawer } from '@/components/general-chat-drawer';
import { SourcesDrawer } from '@/components/sources-drawer';
import { PricingModal } from '@/components/subscription/pricing-modal';
import { RefreshSourcesButton } from '@/components/ui/refresh-sources-button';
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'test' }, loading: false, getToken: vi.fn() }) }));
vi.mock('@/hooks/useProfile', () => ({ useProfile: () => ({ profile: null }) }));
vi.mock('@/hooks/useCanAccessChat', () => ({ useCanAccessChat: () => ({ canAccess: true }) }));
vi.mock('@/components/ui/sheet', () => ({
 Sheet: ({ open, children }: { open: boolean; children: ReactNode }) => open ? <div>{children}</div> : null,
 SheetContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
 SheetHeader: ({ children }: { children: ReactNode }) => <div>{children}</div>,
 SheetTitle: ({ children }: { children: ReactNode }) => <div>{children}</div>,
 SheetDescription: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
beforeEach(() => { localStorage.clear(); vi.spyOn(window, 'confirm').mockReturnValue(true); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
describe('component state transitions', () => {
 it('prefills the question, preserves user edits, and accepts a changed fallback question', () => {
  const view=render(<GeneralChatDrawer isOpen onOpenChange={vi.fn()} initialQuestion="Primera pregunta" />);
  const input=screen.getByPlaceholderText('Pregunta sobre cualquier tema...');
  expect(input).toHaveValue('Primera pregunta');
  fireEvent.change(input,{target:{value:'Mi edición'}});
  view.rerender(<GeneralChatDrawer isOpen onOpenChange={vi.fn()} initialQuestion="Primera pregunta" />);
  expect(input).toHaveValue('Mi edición');
  view.rerender(<GeneralChatDrawer isOpen onOpenChange={vi.fn()} initialQuestion="Nueva pregunta" />);
  expect(input).toHaveValue('Nueva pregunta');
 });
 it('clears a promo code when the modal closes and reopens', () => {
  const view=render(<PricingModal isOpen onOpenChange={vi.fn()} />);
  fireEvent.change(screen.getByPlaceholderText('Introduce tu codigo'),{target:{value:'OLD-CODE'}});
  view.rerender(<PricingModal isOpen={false} onOpenChange={vi.fn()} />);
  view.rerender(<PricingModal isOpen onOpenChange={vi.fn()} />);
  expect(screen.getByPlaceholderText('Introduce tu codigo')).toHaveValue('');
  expect(screen.getByRole('button',{name:'Canjear Codigo'})).toBeDisabled();
 });
 it('keeps stored choices, migrates defaults and does not resurrect a default deleted during this session', async () => {
  localStorage.setItem('verity_rss_sources',JSON.stringify([{id:'personal',name:'Mi fuente',url:'https://example.test/rss',category:'General',active:false}]));
  render(<SourcesDrawer isOpen onOpenChange={vi.fn()} />);
  expect(screen.getByText('Mi fuente')).toBeInTheDocument();
  await waitFor(()=>expect(JSON.parse(localStorage.getItem('verity_rss_sources')!).length).toBeGreaterThan(1));
  const stored=JSON.parse(localStorage.getItem('verity_rss_sources')!);expect(stored[0].active).toBe(false);
  const removedId=stored[1].id;fireEvent.click(screen.getAllByTitle('Eliminar')[1]);
  await waitFor(()=>expect(JSON.parse(localStorage.getItem('verity_rss_sources')!).some((source:{id:string})=>source.id===removedId)).toBe(false));
 });
 it('disables successful refresh during its actual cooldown and re-enables at expiry', async () => {
  const nativeTimeout=globalThis.setTimeout;
  const timers=vi.spyOn(globalThis,'setTimeout').mockImplementation(((callback:TimerHandler,delay?:number,...args:unknown[])=>{
   if(delay===2000)return 0; // Isolate the unrelated full-page reload.
   return nativeTimeout(callback,delay,...args);
  }) as typeof setTimeout);
  const fetchMock=vi.fn().mockResolvedValue({ok:true,json:async()=>({data:{totalNewArticles:2}})});vi.stubGlobal('fetch',fetchMock);
  render(<RefreshSourcesButton />);const button=screen.getByRole('button',{name:'Actualizar fuentes'});fireEvent.click(button);
  await waitFor(()=>expect(button).toBeDisabled());
  await waitFor(()=>expect(timers.mock.calls.some(([,delay])=>typeof delay==='number'&&delay>299000)).toBe(true));
  const [expire,delay]=timers.mock.calls.find(([,timeout])=>typeof timeout==='number'&&timeout>299000)!;
  expect(delay).toBeLessThanOrEqual(300000);act(()=>{(expire as ()=>void)();});expect(button).toBeEnabled();expect(fetchMock).toHaveBeenCalledTimes(1);
 });
});
