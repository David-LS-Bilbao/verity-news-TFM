/** Ingestion is an explicit administrator operation, never a side effect of a public read. */
'use client';
export function AutoIngestProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
