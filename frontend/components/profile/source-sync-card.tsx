'use client';

import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useAdminAccess } from '@/hooks/useAdminAccess';
import { useGlobalRefresh } from '@/hooks/useNews';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export function SourceSyncCard() {
  const { isAdmin } = useAdminAccess();
  const synchronize = useGlobalRefresh();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  if (!isAdmin) return null;

  async function handleSync() {
    if (busy || !isAdmin) return;
    setBusy(true);
    setMessage('');
    setError('');
    try {
      const result = await synchronize();
      setMessage(`Sincronización finalizada: ${result.data.totalNewArticles} noticias nuevas.`);
    } catch {
      setError('No se pudieron sincronizar las fuentes. Comprueba tus permisos y la disponibilidad del servicio antes de volver a intentarlo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mb-6">
      <CardHeader><CardTitle>Administración de fuentes</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Consulta los RSS configurados e incorpora noticias nuevas. Esta operación requiere permisos de administrador.
        </p>
        <Button onClick={handleSync} disabled={busy} className="gap-2">
          <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
          {busy ? 'Sincronizando fuentes…' : 'Sincronizar fuentes'}
        </Button>
        {message && <p role="status" className="text-sm">{message}</p>}
        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      </CardContent>
    </Card>
  );
}
