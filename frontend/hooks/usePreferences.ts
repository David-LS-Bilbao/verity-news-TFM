/**
 * usePreferences Hook
 * Sprint 19.8 - Ajustes de Visualización
 *
 * Gestiona las preferencias de usuario para apariencia y accesibilidad.
 * Persistencia en localStorage.
 */

'use client';

import { useSyncExternalStore, useEffect } from 'react';

export type FontSize = 'sm' | 'base' | 'lg' | 'xl';
export type ViewMode = 'compact' | 'comfortable';
export type MaxContentWidth = 'narrow' | 'normal' | 'wide' | 'full';

export interface Preferences {
  fontSize: FontSize;
  reduceMotion: boolean;
  viewMode: ViewMode;
  maxContentWidth: MaxContentWidth; // Ayuda con dislexia y concentración
}

const STORAGE_KEY = 'verity-news-preferences';

const DEFAULT_PREFERENCES: Preferences = {
  fontSize: 'base',
  reduceMotion: false,
  viewMode: 'comfortable',
  maxContentWidth: 'normal', // 800px por defecto
};

// Appearance preferences form a browser external store. React reads a stable
// snapshot, and subscribes to both cross-tab and same-window changes.
let cachedRaw: string | null | undefined;
let cachedPreferences = DEFAULT_PREFERENCES;
let memoryOnly = false;
const CHANGE_EVENT = 'verity:preferences-changed';
function readPreferences(): Preferences {
  if (typeof window === 'undefined') return DEFAULT_PREFERENCES;
  if (memoryOnly) return cachedPreferences;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      const value = raw ? JSON.parse(raw) : {};
      cachedPreferences = {
        fontSize: ['sm', 'base', 'lg', 'xl'].includes(value?.fontSize) ? value.fontSize : DEFAULT_PREFERENCES.fontSize,
        reduceMotion: typeof value?.reduceMotion === 'boolean' ? value.reduceMotion : DEFAULT_PREFERENCES.reduceMotion,
        viewMode: ['compact', 'comfortable'].includes(value?.viewMode) ? value.viewMode : DEFAULT_PREFERENCES.viewMode,
        maxContentWidth: ['narrow', 'normal', 'wide', 'full'].includes(value?.maxContentWidth) ? value.maxContentWidth : DEFAULT_PREFERENCES.maxContentWidth,
      };
    }
  } catch { cachedPreferences = DEFAULT_PREFERENCES; }
  return cachedPreferences;
}
function subscribePreferences(notify: () => void) {
  const storage = (event: StorageEvent) => { if (event.key === STORAGE_KEY || event.key === null) { memoryOnly = false; notify(); } };
  window.addEventListener('storage', storage);
  window.addEventListener(CHANGE_EVENT, notify);
  return () => { window.removeEventListener('storage', storage); window.removeEventListener(CHANGE_EVENT, notify); };
}
const serverPreferences = () => DEFAULT_PREFERENCES;
const clientLoaded = () => true;
const serverLoaded = () => false;
function writePreferences(changes: Partial<Preferences>) {
  const next = { ...readPreferences(), ...changes };
  const raw = JSON.stringify(next);
  try { window.localStorage.setItem(STORAGE_KEY, raw); memoryOnly = false; }
  catch { memoryOnly = true; }
  cachedPreferences = next; cachedRaw = raw;
  window.dispatchEvent(new Event(CHANGE_EVENT));
}
export function usePreferences() {
  const preferences = useSyncExternalStore(subscribePreferences, readPreferences, serverPreferences);
  const isLoaded = useSyncExternalStore(subscribePreferences, clientLoaded, serverLoaded);
  useEffect(() => { applyPreferencesToDocument(preferences); }, [preferences]);
  return {
    preferences, isLoaded,
    updateFontSize: (fontSize: FontSize) => writePreferences({ fontSize }),
    updateReduceMotion: (reduceMotion: boolean) => writePreferences({ reduceMotion }),
    updateViewMode: (viewMode: ViewMode) => writePreferences({ viewMode }),
    updateMaxContentWidth: (maxContentWidth: MaxContentWidth) => writePreferences({ maxContentWidth }),
    resetToDefaults: () => writePreferences(DEFAULT_PREFERENCES),
  };
}

/**
 * Apply preferences to the document element
 * This allows global CSS styling based on data attributes
 */
function applyPreferencesToDocument(preferences: Preferences) {
  if (typeof document === 'undefined') return;

  const root = document.documentElement;

  // Apply font size class
  // Remove all font size classes first
  root.classList.remove('theme-font-sm', 'theme-font-base', 'theme-font-lg', 'theme-font-xl');
  root.classList.add(`theme-font-${preferences.fontSize}`);

  // Apply reduce motion preference
  if (preferences.reduceMotion) {
    root.classList.add('reduce-motion');
  } else {
    root.classList.remove('reduce-motion');
  }

  // Apply view mode
  root.setAttribute('data-view-mode', preferences.viewMode);

  // Apply max content width (accessibility for dyslexia and focus)
  root.setAttribute('data-content-width', preferences.maxContentWidth);

  console.log('[Preferences] Applied to document:', {
    fontSizeClass: `theme-font-${preferences.fontSize}`,
    reduceMotion: preferences.reduceMotion,
    viewMode: preferences.viewMode,
    maxContentWidth: preferences.maxContentWidth,
  });
}

/**
 * Get font size label for display
 */
export function getFontSizeLabel(size: FontSize): string {
  const labels: Record<FontSize, string> = {
    sm: 'Pequeña',
    base: 'Normal',
    lg: 'Grande',
    xl: 'Muy Grande',
  };
  return labels[size];
}

/**
 * Get view mode label for display
 */
export function getViewModeLabel(mode: ViewMode): string {
  const labels: Record<ViewMode, string> = {
    compact: 'Compacta',
    comfortable: 'Cómoda',
  };
  return labels[mode];
}

/**
 * Get max content width label for display
 */
export function getMaxContentWidthLabel(width: MaxContentWidth): string {
  const labels: Record<MaxContentWidth, string> = {
    narrow: 'Estrecho (600px)',
    normal: 'Normal (800px)',
    wide: 'Amplio (1000px)',
    full: 'Completo',
  };
  return labels[width];
}
