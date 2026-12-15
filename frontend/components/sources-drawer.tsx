'use client';

/**
 * Sources Drawer Component - Enhanced with LocalStorage Persistence
 * 
 * FEATURE: RSS AUTO-DISCOVERY + SOURCES MANAGER (Sprint 9)
 * Gestiona fuentes RSS con búsqueda de catálogo y persistencia local.
 */

import { useState, useEffect, useMemo, useSyncExternalStore } from 'react';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { RssLookup, sectionName } from '@/components/rss-lookup';
import { Badge } from '@/components/ui/badge';

// import { Switch } from '@/components/ui/switch'; // TODO: Instalar con: npx shadcn@latest add switch
// import { toast } from 'sonner'; // TODO: Instalar con: npx shadcn@latest add sonner
import { type RssMatch, discoverLocalSources, type DiscoveredLocalSource } from '@/lib/api';
import { Loader2, Rss, Trash2, ToggleLeft, ToggleRight, MapPin, ChevronDown, ChevronUp, Search } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useProfile } from '@/hooks/useProfile';

const STORAGE_KEY = 'verity_rss_sources';

import { DEFAULT_SOURCES, REGION_TO_SOURCES, type RssSource } from '@/lib/default-sources';

interface SourcesDrawerProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Sprint 32: Componente auxiliar para renderizar una fuente RSS
 */
interface SourceItemProps {
  source: RssSource;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
}

function SourceItem({ source, onToggle, onDelete }: SourceItemProps) {
  return (
    <div className="flex items-center gap-3 p-3 border rounded-lg hover:bg-muted/30 transition-colors">
      <button
        onClick={() => onToggle(source.id)}
        className="shrink-0"
        title={source.active ? 'Desactivar' : 'Activar'}
      >
        {source.active ? (
          <ToggleRight className="size-5 text-primary" />
        ) : (
          <ToggleLeft className="size-5 text-muted-foreground" />
        )}
      </button>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="font-medium text-sm truncate">{source.name}</p>
          <Badge variant="secondary" className="text-xs">
            {source.category}
          </Badge>
          {source.region && (
            <Badge variant="outline" className="text-xs gap-1">
              <MapPin className="size-3" />
              {source.region}
            </Badge>
          )}
        </div>
        <p className="text-xs text-muted-foreground truncate">
          {source.url}
        </p>
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={() => onDelete(source.id)}
        title="Eliminar"
      >
        <Trash2 className="size-4 text-destructive" />
      </Button>
    </div>
  );
}

function readSourcesStorage(): string | null | undefined {
  try { return localStorage.getItem(STORAGE_KEY); } catch { return null; }
}
function serverSourcesStorage(): undefined { return undefined; }
function subscribeSourcesStorage(notify: () => void) {
  const listener = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) notify();
  };
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}

export function SourcesDrawer({ isOpen, onOpenChange }: SourcesDrawerProps) {
  const { user, loading: authLoading, getToken } = useAuth();
  const { profile } = useProfile(user, authLoading, getToken);

  const discoveryToken = async (): Promise<string> => {
    if (authLoading || !user) throw new Error('Inicia sesión para buscar fuentes RSS');
    const token = await getToken();
    if (!token?.trim()) throw new Error('La sesión no está disponible. Inicia sesión de nuevo.');
    return token;
  };

  const [editedSources, setSources] = useState<RssSource[] | null>(null);
  const [newName, setNewName] = useState('');

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [showAllLocalSources, setShowAllLocalSources] = useState(false);

  // Sprint 32: Estado para descubrimiento automático de fuentes locales
  const [isDiscoveringLocal, setIsDiscoveringLocal] = useState(false);
  const [discoveredSources, setDiscoveredSources] = useState<DiscoveredLocalSource[]>([]);
  const [selectedDiscovered, setSelectedDiscovered] = useState<Set<number>>(new Set());

  const storedSources = useSyncExternalStore(subscribeSourcesStorage, readSourcesStorage, serverSourcesStorage);
  const sources = useMemo(() => {
    if (editedSources !== null) return editedSources;
    try {
      const stored: RssSource[] = storedSources ? JSON.parse(storedSources) : [];
      const ids = new Set(stored.map(source => source.id));
      return [...stored, ...DEFAULT_SOURCES.filter(source => !ids.has(source.id))];
    } catch {
      return DEFAULT_SOURCES;
    }
  }, [editedSources, storedSources]);

  // Do not overwrite browser storage with the server snapshot during hydration.
  useEffect(() => {
    if (storedSources !== undefined && sources.length > 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sources));
    }
  }, [sources, storedSources]);

  function saveRss(row: RssMatch) {
    const existing = sources.find(item => item.url === row.url);
    if (existing) {
      setSources(sources.map(item => item.url === row.url ? { ...item, active: true } : item));
    } else {
      setSources([...sources, { id: 'rss-' + crypto.randomUUID(), name: row.name, url: row.url,
        category: row.category === 'general' ? 'General' : sectionName(row.category), active: true }]);
    }
    setSelectedCategory('all');
  }

  /**
   * Toggle activo/inactivo de una fuente
   */
  const toggleSource = (id: string) => {
    setSources(sources.map(s => s.id === id ? { ...s, active: !s.active } : s));
  };

  /**
   * Elimina una fuente
   */
  const deleteSource = (id: string) => {
    if (confirm('¿Eliminar esta fuente?')) {
      setSources(sources.filter(s => s.id !== id));
      // toast.success('Fuente eliminada');
    }
  };

  /**
   * Sprint 32: Obtener IDs de fuentes recomendadas según ubicación del usuario
   */
  const getRecommendedSourceIds = (): string[] => {
    if (!profile?.location) return [];

    const locationParts = profile.location.split(',').map(p => p.trim());
    const recommendedIds = new Set<string>();

    // Buscar coincidencias en REGION_TO_SOURCES
    locationParts.forEach(part => {
      const matchingRegion = Object.keys(REGION_TO_SOURCES).find(
        region => region.toLowerCase() === part.toLowerCase()
      );

      if (matchingRegion) {
        REGION_TO_SOURCES[matchingRegion].forEach(id => recommendedIds.add(id));
      }
    });

    return Array.from(recommendedIds);
  };

  /**
   * Seleccionar/Deseleccionar todas las fuentes
   */
  const toggleAllSources = () => {
    const allActive = sources.every(s => s.active);
    setSources(sources.map(s => ({ ...s, active: !allActive })));
  };

  /**
   * Restaurar fuentes por defecto
   */
  const resetToDefaults = () => {
    if (confirm('¿Restaurar fuentes por defecto? Se perderán tus cambios.')) {
      setSources(DEFAULT_SOURCES);
      alert('Fuentes restauradas');
    }
  };

  /**
   * Sprint 32: Descubrir fuentes locales automáticamente con Gemini
   */
  const handleDiscoverLocal = async () => {
    if (!profile?.location) {
      alert('Configura tu ubicación en el perfil primero');
      return;
    }

    setIsDiscoveringLocal(true);
    setDiscoveredSources([]);
    setSelectedDiscovered(new Set());

    try {
      const locationParts = profile.location.split(',').map(p => p.trim());
      const city = locationParts[0]; // "Mostoles, Madrid" -> "Mostoles"
      const province = locationParts[1]; // "Mostoles, Madrid" -> "Madrid"

      console.log(`[SourcesDrawer] 🔍 Discovering local sources for "${city}" (province: "${province ?? 'none'}")`);

      // Buscar primero por ciudad específica
      let discovered = await discoverLocalSources(city, 10, await discoveryToken());

      // Si la ciudad devuelve pocos resultados (<3) y hay provincia, intentar por provincia
      if (discovered.length < 3 && province) {
        console.log(`[SourcesDrawer] ⚠️ Few results for "${city}" (${discovered.length}), falling back to province: "${province}"`);
        const provinceResults = await discoverLocalSources(province, 10, await discoveryToken());

        // Combinar resultados, evitando duplicados por nombre
        const existingNames = new Set(discovered.map(d => d.name.toLowerCase()));
        const uniqueProvince = provinceResults.filter(d => !existingNames.has(d.name.toLowerCase()));
        discovered = [...discovered, ...uniqueProvince];

        console.log(`[SourcesDrawer] ✅ Combined: ${discovered.length} sources (city + province)`);
      }

      console.log(`[SourcesDrawer] ✅ Found ${discovered.length} sources`);
      setDiscoveredSources(discovered);

      if (discovered.length === 0) {
        alert(`No se encontraron fuentes locales para ${city}${province ? ` ni para ${province}` : ''}. Intenta con el buscador manual.`);
      }
    } catch (error) {
      console.error('[SourcesDrawer] Error discovering local sources:', error);
      alert(`Error al buscar fuentes: ${error instanceof Error ? error.message : 'Error desconocido'}`);
    } finally {
      setIsDiscoveringLocal(false);
    }
  };

  /**
   * Sprint 32: Añadir fuentes descubiertas seleccionadas
   */
  const handleAddDiscovered = () => {
    const toAdd = Array.from(selectedDiscovered).map(index => {
      const discovered = discoveredSources[index];
      return {
        id: discovered.name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, ''),
        name: discovered.name,
        url: discovered.rssUrl,
        category: 'Local',
        active: true,
        region: discovered.region,
      } as RssSource;
    });

    // Evitar duplicados
    const existingIds = new Set(sources.map(s => s.id));
    const existingUrls = new Set(sources.map(s => s.url));
    const newSources = toAdd.filter(s => !existingIds.has(s.id) && !existingUrls.has(s.url));

    if (newSources.length === 0) {
      alert('Todas las fuentes seleccionadas ya están añadidas');
      return;
    }

    setSources([...sources, ...newSources]);
    alert(`✅ ${newSources.length} fuentes añadidas correctamente`);

    // Reset discovery state
    setDiscoveredSources([]);
    setSelectedDiscovered(new Set());
  };

  // Filtrar por categoría
  const filteredSources = selectedCategory === 'all' 
    ? sources 
    : sources.filter(s => s.category === selectedCategory);

  const categories = ['all', ...Array.from(new Set(sources.map(s => s.category)))];
  const activeCount = sources.filter(s => s.active).length;

  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-2xl p-0 flex flex-col">
        <div className="p-6 border-b shrink-0">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <Rss className="size-5" />
              Gestionar Fuentes RSS
            </SheetTitle>
            <SheetDescription>
              {activeCount} de {sources.length} fuentes activas · Preferencias de este navegador
            </SheetDescription>
          </SheetHeader>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="p-6 space-y-6">
            <div className="rounded-lg border bg-muted/30 p-4 text-sm">
              <RssLookup key={user?.uid} label="Buscar fuente por nombre de medio" button="Buscar" query={newName} onChange={setNewName}
                hint="Elige un RSS para guardarlo en este navegador. La selección no modifica el catálogo común."
                action={row => {
                  const existing = sources.find(source => source.url === row.url);
                  return existing?.active ? <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">Ya está activa</p> :
                    <Button type="button" variant="outline" size="sm" onClick={() => saveRss(row)}>{existing ? 'Activar fuente' : 'Añadir fuente'}</Button>;
                }} />
              <div className="mt-3 flex flex-wrap gap-2 border-t pt-2">
                <Button variant="ghost" size="sm" onClick={toggleAllSources}>
                  {sources.every(s => s.active) ? 'Deseleccionar todas' : 'Seleccionar todas'}
                </Button>
                <Button variant="ghost" size="sm" onClick={resetToDefaults}>Restaurar fuentes</Button>
              </div>
            </div>

            {/* Filtros por categoría */}
            <div>
              <h3 className="font-semibold text-sm mb-3">Filtrar por categoría</h3>
              <div className="flex gap-2 flex-wrap">
                {categories.map(cat => (
                  <Badge
                    key={cat}
                    variant={selectedCategory === cat ? 'default' : 'outline'}
                    className="cursor-pointer"
                    onClick={() => setSelectedCategory(cat)}
                  >
                    {cat === 'all' ? 'Todas' : cat}
                  </Badge>
                ))}
              </div>
            </div>

            {/* Sprint 32: Fuentes recomendadas según ubicación del usuario */}
            {selectedCategory === 'Local' && profile?.location && (() => {
              const recommendedIds = getRecommendedSourceIds();
              const recommendedSources = sources.filter(s => recommendedIds.includes(s.id));

              if (recommendedSources.length > 0) {
                return (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <MapPin className="size-4 text-primary" />
                        <h3 className="font-semibold text-sm">
                          Recomendadas para {profile.location.split(',')[0]} ({recommendedSources.length})
                        </h3>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleDiscoverLocal}
                        disabled={isDiscoveringLocal}
                        className="gap-1"
                      >
                        {isDiscoveringLocal ? (
                          <>
                            <Loader2 className="size-3 animate-spin" />
                            Buscando...
                          </>
                        ) : (
                          <>
                            <Search className="size-3" />
                            Buscar más
                          </>
                        )}
                      </Button>
                    </div>
                    <div className="space-y-2">
                      {recommendedSources.map(source => (
                        <SourceItem
                          key={source.id}
                          source={source}
                          onToggle={toggleSource}
                          onDelete={deleteSource}
                        />
                      ))}
                    </div>
                  </div>
                );
              }
              return null;
            })()}

            {/* Sprint 32: Resultados del descubrimiento automático */}
            {discoveredSources.length > 0 && selectedCategory === 'Local' && (
              <div className="space-y-2 border rounded-lg p-4 bg-blue-50/50 dark:bg-blue-950/20">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-sm">
                    Fuentes encontradas ({discoveredSources.length})
                  </h3>
                  <Button
                    size="sm"
                    onClick={handleAddDiscovered}
                    disabled={selectedDiscovered.size === 0}
                  >
                    Añadir {selectedDiscovered.size > 0 ? `${selectedDiscovered.size} ` : ''}seleccionadas
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Selecciona las fuentes que deseas añadir a tu lista
                </p>
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {discoveredSources.map((discovered, index) => (
                    <div
                      key={index}
                      className="flex items-start gap-3 p-3 border rounded-lg bg-white dark:bg-gray-900 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                      onClick={() => {
                        const newSelected = new Set(selectedDiscovered);
                        if (newSelected.has(index)) {
                          newSelected.delete(index);
                        } else {
                          newSelected.add(index);
                        }
                        setSelectedDiscovered(newSelected);
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={selectedDiscovered.has(index)}
                        onChange={() => {}} // Handled by div onClick
                        className="mt-1 cursor-pointer"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-medium text-sm">{discovered.name}</p>
                          <Badge variant="secondary" className="text-xs">Local</Badge>
                          {discovered.verified && (
                            <Badge variant="outline" className="text-xs text-green-600">✓ Verificado</Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground truncate">{discovered.rssUrl}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Todas las fuentes (o fuentes filtradas por categoría) */}
            <div className="space-y-2">
              {selectedCategory === 'Local' && profile?.location && getRecommendedSourceIds().length > 0 ? (
                // Si hay fuentes recomendadas, mostrar toggle para ver todas
                <div>
                  <button
                    onClick={() => setShowAllLocalSources(!showAllLocalSources)}
                    className="flex items-center gap-2 w-full text-sm font-semibold hover:text-primary transition-colors"
                  >
                    {showAllLocalSources ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                    Todas las fuentes locales ({filteredSources.length})
                  </button>
                  {showAllLocalSources && (
                    <div className="space-y-2 mt-2">
                      {filteredSources.map(source => (
                        <SourceItem
                          key={source.id}
                          source={source}
                          onToggle={toggleSource}
                          onDelete={deleteSource}
                        />
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                // Comportamiento normal: mostrar todas las fuentes
                <>
                  <h3 className="font-semibold text-sm">
                    Fuentes ({filteredSources.length})
                  </h3>
                  <div className="space-y-2">
                    {filteredSources.map(source => (
                      <SourceItem
                        key={source.id}
                        source={source}
                        onToggle={toggleSource}
                        onDelete={deleteSource}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
