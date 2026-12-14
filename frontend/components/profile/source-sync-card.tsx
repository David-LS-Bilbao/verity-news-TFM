'use client';

import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { AdminAreaContext } from '@/components/admin/admin-context';
import { useAdminAuthority } from '@/hooks/useAdminAuthority';
import { useAdminAccess } from '@/hooks/useAdminAccess';
import { useGlobalRefresh } from '@/hooks/useNews';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export function SourceSyncCard() {
  const { isAdmin } = useAdminAccess();
  const { user } = useAuth();
  if (!isAdmin || !user) return null;
  return <AdminAreaContext.Provider value={{ allowed: isAdmin, uid: user.uid }}><AuthorizedSourceSync key={user.uid} /></AdminAreaContext.Provider>;
}
function AuthorizedSourceSync() {
  const permission = useAdminAuthority();
  const canSynchronize = permission.data?.data.writesAvailable === true && permission.data.data.capabilities.includes('sources.sync');
  const synchronize = useGlobalRefresh();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');



  async function handleSync() {
    if (busy || !canSynchronize) return;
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
          Consulta los RSS configurados e incorpora noticias nuevas. Esta operación requiere permiso específico de sincronización.
        </p>
        {permission.loading ? <p role="status" className="text-sm">Comprobando permiso de sincronización…</p> : !canSynchronize ? <p className="text-sm text-muted-foreground">Tu cuenta dispone de consulta de fuentes. La sincronización global requiere una concesión administrativa vigente.</p> : null}
        <Link href="/admin/sources" className="inline-flex min-h-11 items-center text-sm text-blue-700">Consultar catálogo en Administración</Link>
        <Button onClick={handleSync} disabled={busy || !canSynchronize} className="gap-2">
          <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
          {busy ? 'Sincronizando fuentes…' : 'Sincronizar fuentes'}
        </Button>
        {message && <p role="status" className="text-sm">{message}</p>}
        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      </CardContent>
    </Card>
  );
}
