'use client';
import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getTokenUsage, type PersonalQuotaUsage, type TokenUsageStats } from '@/lib/api';
import { Loader2 } from 'lucide-react';
interface TokenUsageCardProps { token: string; }
interface State { token: string; stats: TokenUsageStats | null; loading: boolean; error: boolean; }
function Quota({ name, quota }: { name: string; quota: PersonalQuotaUsage }) {
  return <section aria-label={name} className="rounded-lg border p-3 space-y-1">
    <h3 className="font-semibold">{name}</h3>
    <p>{quota.used.toLocaleString('es-ES')} de {quota.limit.toLocaleString('es-ES')} usados o reservados</p>
    <p>Pendientes incluidos: {quota.pending.toLocaleString('es-ES')}</p>
    <p>Disponibles: {quota.remaining.toLocaleString('es-ES')}</p>
  </section>;
}
export function TokenUsageCard({ token }: TokenUsageCardProps) {
  const [state, setState] = useState<State>({ token: '', stats: null, loading: true, error: false });
  useEffect(() => {
    let current = true;
    async function load() {
      if (!token) return;
      setState({ token, stats: null, loading: true, error: false });
      try {
        const stats = await getTokenUsage(token);
        if (current) setState({ token, stats, loading: false, error: false });
      } catch {
        if (current) setState({ token, stats: null, loading: false, error: true });
      }
    }
    void load();
    return () => { current = false; };
  }, [token]);
  const loading = Boolean(token) && (state.token !== token || state.loading);
  const stats = state.token === token ? state.stats : null;
  return <Card>
    <CardHeader><CardTitle>Mi consumo mensual</CardTitle><CardDescription>Actividad y cuotas de tu cuenta</CardDescription></CardHeader>
    <CardContent className="space-y-4">
      {!token ? <p>Inicia sesión para consultar tu consumo.</p> : loading ? <Loader2 aria-label="Cargando consumo" className="h-8 w-8 animate-spin" /> : state.error ?
        <p role="alert">No se pudo cargar tu consumo. Vuelve a intentarlo.</p> : stats ? <>
          <p>Periodo: {stats.period} (UTC)</p>
          <Quota name="Cuota de análisis" quota={stats.quota.analysis} />
          <Quota name="Cuota de chat" quota={stats.quota.chat} />
          <p>Búsquedas registradas: {stats.usageStats.searchesPerformed.toLocaleString('es-ES')}</p>
          <div className="text-sm text-muted-foreground"><p>Tokens: no atribuidos</p><p>Coste: no atribuido</p></div>
          <p className="text-xs text-muted-foreground">{stats.note}</p>
        </> : null}
    </CardContent>
  </Card>;
}
