/**
 * Auto-Ingest Provider (Sprint 35)
 * Wraps useAutoIngest hook for integration in Server Component layout
 */

'use client';

import { usePathname } from 'next/navigation';
import { useAutoIngest } from '@/hooks/useAutoIngest';

export function AutoIngestProvider({ children }: { children: React.ReactNode }) {
  // Trigger auto-ingestion on mount
  const pathname = usePathname();
  const isMediaReader = pathname === '/medios' || pathname?.startsWith('/medios/');
  useAutoIngest(!isMediaReader);

  // This is a passthrough provider - just triggers the hook
  return <>{children}</>;
}
