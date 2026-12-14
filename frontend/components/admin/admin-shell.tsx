'use client';

import { useMemo, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useAdminAccess } from '@/hooks/useAdminAccess';
import { useAdminRead } from '@/hooks/useAdminRead';
import { AdminAreaContext, AdminDashboardContext } from './admin-context';
import type { AdminDashboard } from '@/lib/admin/types';

export const ADMIN_LINKS = [
  ['/admin', 'Resumen'], ['/admin/users', 'Usuarios y accesos'], ['/admin/plans', 'Planes y límites'],
  ['/admin/sources', 'Noticias y RSS'], ['/admin/mba', 'Media Bias Atlas'], ['/admin/ai-usage', 'AI Observer'],
  ['/admin/system', 'Sistema y datos'], ['/admin/security', 'Seguridad y auditoría'], ['/admin/configuration', 'Configuración'],
] as const;

function AdministrativeContent({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const overview = useAdminRead<AdminDashboard>('/api/internal/admin/overview');
  const environment = overview.data?.data.verity?.environment ?? overview.data?.data.mba?.environment;
  const environmentText = { local: 'LOCAL · Firebase de staging', staging: 'STAGING', production: 'PRODUCCIÓN', unknown: 'Entorno no disponible' }[environment ?? 'unknown'];
  return (
    <AdminDashboardContext.Provider value={overview}>
      <div className="min-h-screen bg-zinc-50 text-zinc-950 dark:bg-zinc-950 dark:text-zinc-100">
        <a href="#admin-content" className="sr-only z-50 rounded bg-white p-3 text-blue-800 focus:not-sr-only focus:absolute">Ir al contenido administrativo</a>
        <header className="border-b border-zinc-200 bg-white px-4 py-5 dark:border-zinc-800 dark:bg-zinc-900 sm:px-7">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
            <div><p className="text-xs font-semibold tracking-wider text-blue-700 dark:text-blue-300">VERITY NEWS V2</p>
              <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold"><ShieldCheck aria-hidden="true" className="h-6 w-6" />Administración</h1>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Consulta de datos y gestión según los permisos de tu cuenta.</p></div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-200">{environmentText}</span>
              <Link href="/" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm text-blue-700 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-blue-300"><ArrowLeft aria-hidden="true" className="h-4 w-4" />Volver a Noticias</Link>
            </div>
          </div>
        </header>
        <div className="mx-auto grid max-w-7xl gap-5 p-4 sm:p-7 md:grid-cols-[14rem_minmax(0,1fr)]">
          <nav aria-label="Navegación administrativa" className="grid h-fit grid-cols-2 gap-1 rounded-xl border border-zinc-200 bg-white p-2 dark:border-zinc-800 dark:bg-zinc-900 md:grid-cols-1">
            {ADMIN_LINKS.map(([href, label]) => <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}
              className={`flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-blue-600 ${pathname === href ? 'bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-100' : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'}`}>{label}</Link>)}
          </nav>
          <main id="admin-content" tabIndex={-1} className="min-w-0 space-y-5 outline-none">{children}</main>
        </div>
      </div>
    </AdminDashboardContext.Provider>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const access = useAdminAccess();
  const value = useMemo(() => ({ allowed: access.isAdmin, uid: user?.uid }), [access.isAdmin, user?.uid]);
  if (loading || access.pending) return <div role="status" className="mx-auto max-w-lg p-8 text-zinc-700 dark:text-zinc-200">Comprobando permiso administrativo…</div>;
  if (!user || !access.isAdmin) return (
    <main className="mx-auto my-12 max-w-lg space-y-4 rounded-xl border border-zinc-200 bg-white p-6 text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100">
      <h1 className="text-xl font-semibold">Acceso administrativo</h1>
      <p role="alert">{access.status === 503 ? 'No se pudo verificar el permiso. Los datos permanecen protegidos.' : access.status === 401 ? 'Tu sesión no es válida. Inicia sesión de nuevo.' : 'Esta sección requiere una cuenta administradora autorizada.'}</p>
      {user && access.status === 503 && <button type="button" onClick={() => void access.recheck()} className="min-h-11 rounded-lg bg-blue-700 px-4 text-white">Volver a comprobar</button>}
      <div className="flex flex-wrap gap-4"><Link href="/login" className="inline-flex min-h-11 items-center text-blue-700 dark:text-blue-300">Iniciar sesión</Link><Link href="/" className="inline-flex min-h-11 items-center text-blue-700 dark:text-blue-300">Volver a Noticias</Link></div>
    </main>
  );
  return <AdminAreaContext.Provider value={value}><AdministrativeContent key={user.uid}>{children}</AdministrativeContent></AdminAreaContext.Provider>;
}
