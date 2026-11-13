'use client';

import { useSyncExternalStore } from 'react';
import { ScrollToTop } from '@/components/ui/scroll-to-top';

/**
 * Evita hydration mismatch por extensiones (ej: Dark Reader) que mutan el SVG
 * antes de hidratar. Renderiza el botón solo tras mount en cliente.
 */
const subscribeToHydration = () => () => {};

export function ClientOnlyScrollToTop() {
  const mounted = useSyncExternalStore(subscribeToHydration, () => true, () => false);

  if (!mounted) {
    return null;
  }

  return <ScrollToTop />;
}
