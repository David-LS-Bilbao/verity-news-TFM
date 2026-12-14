'use client';

import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { useAdminAccess } from '@/hooks/useAdminAccess';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export function SourceSyncCard() {
  const { isAdmin } = useAdminAccess();
  const { user } = useAuth();
  if (!isAdmin || !user) return null;
  return (
    <Card className="mb-6">
      <CardHeader><CardTitle>Administración de fuentes</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Consulta los catálogos y su historial. Si tienes permiso, selecciona una fuente para editarla o sincronizarla.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/admin/sources" className="inline-flex min-h-11 items-center text-sm text-blue-700 dark:text-blue-300">Consultar catálogo en Administración</Link>
          <Link href="/admin/mba" className="inline-flex min-h-11 items-center text-sm text-blue-700 dark:text-blue-300">Gestionar medios de MBA</Link>
        </div>
      </CardContent>
    </Card>
  );
}
