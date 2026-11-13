import { act, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TokenUsageCard } from '@/components/token-usage-card';
import { getTokenUsage } from '@/lib/api';
vi.mock('@/lib/api',()=>({getTokenUsage:vi.fn()}));
const stats=(period='2026-11')=>({scope:'user' as const,period,usageStats:{articlesAnalyzed:2,chatMessages:1,searchesPerformed:3},quota:{analysis:{limit:500,used:2,pending:1,remaining:498},chat:{limit:20,used:1,pending:0,remaining:19}},session:null,tokens:null,cost:null,note:'Consumo mensual propio. Las reservas pendientes permanecen incluidas.'});
beforeEach(()=>vi.clearAllMocks());
describe('personal monthly usage',()=>{
 it('shows the user period and quota totals without adding pending reservations twice',async()=>{
  vi.mocked(getTokenUsage).mockResolvedValue(stats());render(<TokenUsageCard token="token-A"/>);
  await screen.findByText('Mi consumo mensual');await screen.findByText(/2026-11/);
  const analysis=screen.getByRole('region',{name:/Cuota de an.lisis/});expect(within(analysis).getByText(/2 de 500/)).toBeVisible();expect(within(analysis).getByText(/Pendientes incluidos: 1/)).toBeVisible();expect(within(analysis).getByText(/Disponibles: 498/)).toBeVisible();
  expect(screen.queryByText(/sesión actual del servidor/i)).not.toBeInTheDocument();
 });
 it('shows missing token/cost attribution explicitly instead of fabricated zero values',async()=>{
  vi.mocked(getTokenUsage).mockResolvedValue(stats());render(<TokenUsageCard token="token-A"/>);await screen.findByText('Tokens: no atribuidos');expect(screen.getByText('Coste: no atribuido')).toBeVisible();expect(screen.queryByText(/€0|0.0000/)).not.toBeInTheDocument();
 });
 it('renders genuine zero usage and a full remaining quota',async()=>{
  const zero=stats();zero.quota.analysis={limit:500,used:0,pending:0,remaining:500};vi.mocked(getTokenUsage).mockResolvedValue(zero);render(<TokenUsageCard token="token-A"/>);await screen.findByText(/0 de 500/);expect(screen.getByText(/Disponibles: 500/)).toBeVisible();
 });
 it('shows a load error without raw provider details',async()=>{
  vi.mocked(getTokenUsage).mockRejectedValue(Error('sensitive-provider-detail'));render(<TokenUsageCard token="token-A"/>);expect(await screen.findByRole('alert')).toBeVisible();expect(screen.queryByText(/sensitive-provider-detail/)).not.toBeInTheDocument();
 });
 it('hides previous-account statistics while another token is loading and ignores late results',async()=>{
  let resolveA!:(value:ReturnType<typeof stats>)=>void;let resolveB!:(value:ReturnType<typeof stats>)=>void;
  vi.mocked(getTokenUsage).mockReturnValueOnce(new Promise(r=>{resolveA=r;})).mockReturnValueOnce(new Promise(r=>{resolveB=r;}));
  const view=render(<TokenUsageCard token="token-A"/>);view.rerender(<TokenUsageCard token="token-B"/>);
  await act(async()=>resolveB(stats('2026-12')));await screen.findByText(/2026-12/);await act(async()=>resolveA(stats('2026-11')));expect(screen.queryByText(/2026-11/)).not.toBeInTheDocument();
 });
 it('hides a loaded account snapshot immediately when a different token begins loading',async()=>{
  let resolveB!:(value:ReturnType<typeof stats>)=>void;vi.mocked(getTokenUsage).mockResolvedValueOnce(stats('2026-11')).mockReturnValueOnce(new Promise(r=>{resolveB=r;}));
  const view=render(<TokenUsageCard token="token-A"/>);await screen.findByText(/2026-11/);view.rerender(<TokenUsageCard token="token-B"/>);expect(screen.queryByText(/2026-11/)).not.toBeInTheDocument();
  await act(async()=>resolveB(stats('2026-12')));await screen.findByText(/2026-12/);
 });
 it('does not request or show personal statistics when the token is absent',async()=>{
  render(<TokenUsageCard token=""/>);expect(getTokenUsage).not.toHaveBeenCalled();expect(screen.queryByText(/de 500/)).not.toBeInTheDocument();
 });
});
