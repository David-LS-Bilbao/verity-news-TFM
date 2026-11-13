'use client';

import { useRouter } from 'next/navigation';
interface FeedClassificationBarProps {
  feedId: string;
  currentPoliticalFilter?: string;
  currentAnalysisFilter?: string;
  currentIdeologyFilter?: string;
}
export function FeedClassificationBar({ feedId, currentPoliticalFilter, currentAnalysisFilter,
  currentIdeologyFilter }: FeedClassificationBarProps) {
  const router = useRouter();
  const setFilters = (updates: { political?: string; analysis?: string; ideology?: string }) => {
    const params = new URLSearchParams();

    const nextPolitical = updates.political !== undefined ? updates.political : (currentPoliticalFilter || '');
    const nextAnalysis = updates.analysis !== undefined ? updates.analysis : (currentAnalysisFilter || '');
    const nextIdeology = updates.ideology !== undefined ? updates.ideology : (currentIdeologyFilter || '');

    if (nextPolitical) params.set('political', nextPolitical);
    if (nextAnalysis) params.set('analysis', nextAnalysis);
    if (nextIdeology) params.set('ideology', nextIdeology);

    const query = params.toString();
    router.push(`/feeds/${feedId}${query ? `?${query}` : ''}`);
  };

  return (
    <div className="my-4 rounded border p-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-medium text-indigo-900">Filtros del feed:</span>
            <select
              className="text-sm border-gray-300 rounded-md shadow-sm focus:border-indigo-500 focus:ring-indigo-500 py-1.5"
              aria-label="Tipo de artículo"
              value={currentPoliticalFilter || ''}
              onChange={(e) => setFilters({ political: e.target.value })}
            >
              <option value="">Todos</option>
              <option value="true">Solo políticos</option>
              <option value="false">Solo no políticos</option>
            </select>

            <select
              className="text-sm border-gray-300 rounded-md shadow-sm focus:border-indigo-500 focus:ring-indigo-500 py-1.5"
              aria-label="Estado del análisis"
              value={currentAnalysisFilter || ''}
              onChange={(e) => setFilters({ analysis: e.target.value })}
            >
              <option value="">Todos los análisis</option>
              <option value="completed">Solo completados</option>
              <option value="failed">Solo fallidos</option>
              <option value="pending">Solo pendientes</option>
            </select>

            <select
              className="text-sm border-gray-300 rounded-md shadow-sm focus:border-indigo-500 focus:ring-indigo-500 py-1.5"
              aria-label="Etiqueta ideológica"
              value={currentIdeologyFilter || ''}
              onChange={(e) => setFilters({ ideology: e.target.value })}
            >
              <option value="">Todas las etiquetas</option>
              <option value="LEFT">Izquierda</option>
              <option value="CENTER_LEFT">Centro-izquierda</option>
              <option value="CENTER">Centro</option>
              <option value="CENTER_RIGHT">Centro-derecha</option>
              <option value="RIGHT">Derecha</option>
              <option value="UNCLEAR">Incierto</option>
            </select>
          </div>
    </div>
  );
}
