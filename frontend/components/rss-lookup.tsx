'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '@/context/AuthContext';
import { searchRssCatalog, type RssMatch } from '@/lib/api';

export const rssKey = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const sectionLabels = new Map(Object.entries({
  espana: 'Nacional', general: 'Portada', tecnologia: 'Tecnología', economia: 'Economía', politica: 'Política',
}));
export const sectionName = (category: string) => sectionLabels.get(category) ?? category.charAt(0).toUpperCase() + category.slice(1);

export function useRssResults() {
  const generationRef = useRef(0);
  const [result, setResult] = useState<{ uid?: string; query: string; rows?: RssMatch[]; error?: string }>();
  function clear() { generationRef.current++; setResult(undefined); }
  return { generationRef, result, setResult, clear };
}

type Props = {
  memory?: ReturnType<typeof useRssResults>;
  query: string; onChange: (text: string) => void; label: string;
  button?: string; extra?: ReactNode; hint?: string;
  action?: (item: RssMatch) => ReactNode;
};

export function RssLookup({ query, onChange, label, button = 'Buscar RSS', extra, hint, action, memory }: Props) {
  const { user, getToken, loading } = useAuth();
  const id = useId();
  const local = useRssResults();
  const { generationRef, result, setResult, clear } = memory ?? local;
  const current = result?.uid === user?.uid && result?.query === query ? result : undefined;
  const busy = current && !current.rows && !current.error;
  const term = query.trim();

  async function search() {
    if (busy || term.length < 2) return;
    const seq = ++generationRef.current;
    const scope = { query, uid: user?.uid };
    setResult(scope);
    try {
      if (loading || !user) throw new Error('Inicia sesión para buscar fuentes RSS.');
      const token = await getToken();
      if (!token?.trim()) throw new Error('La sesión no está disponible. Inicia sesión de nuevo.');
      const rows = await searchRssCatalog(term, token);
      if (seq === generationRef.current) setResult({ ...scope, rows });
    } catch (error) {
      if (seq === generationRef.current) setResult({ ...scope, error: error instanceof Error ? error.message : 'Búsqueda no disponible.' });
    }
  }

  return <div className="min-w-0 space-y-3">
    <form className="flex flex-wrap items-end gap-3" onSubmit={event => { event.preventDefault(); void search(); }}>
      <label className="min-w-0 flex-1 basis-52" htmlFor={id}>{label}
        <input id={id} type="search" value={query} maxLength={100} placeholder="Ej: El País, BBC News, The Guardian..."
          className="mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          onChange={event => { clear(); onChange(event.target.value); }} />
      </label>
      {extra}
      <button type="submit" className="min-h-11 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
        disabled={!!busy || term.length < 2}>{busy ? 'Buscando…' : button}</button>
    </form>
    {hint && <p className="text-xs text-zinc-600 dark:text-zinc-300">{hint}</p>}
    {current?.error && <p role="alert" className="text-sm">{current.error}</p>}
    {current?.rows && <section aria-label="Resultados RSS" className="space-y-2 rounded-xl border border-blue-200 bg-blue-50/50 p-3 dark:border-blue-900 dark:bg-blue-950/30">
      <div className="flex items-center justify-between gap-2">
        <p role="status" className="text-sm font-semibold">{current.rows.length ? 'RSS encontrados · ' + current.rows.length : 'Sin coincidencias en el catálogo RSS. Prueba otro nombre o el dominio del medio.'}</p>
        <button type="button" className="min-h-10 text-sm underline" onClick={clear}>Cerrar</button>
      </div>
      {!!current.rows.length && <p className="text-xs">Direcciones del catálogo. La búsqueda no comprueba su disponibilidad en directo.</p>}
      <ul className="max-h-80 space-y-2 overflow-y-auto">
        {current.rows.map(row => <li key={row.url} className="min-w-0 space-y-1 rounded-lg bg-white p-3 text-sm [overflow-wrap:anywhere] dark:bg-zinc-900">
          <div><strong>{row.name}</strong> · {sectionName(row.category)}{row.country && ' · ' + row.country}</div>
          <div className="text-xs text-zinc-600 dark:text-zinc-300">{row.source === 'verity' ? 'Verity' : 'Directorio'} · <span className="select-all">{row.url}</span></div>
          {action?.(row)}
        </li>)}
      </ul>
    </section>}
  </div>;
}
