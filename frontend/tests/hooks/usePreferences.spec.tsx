import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { usePreferences } from '@/hooks/usePreferences';
const key = 'verity-news-preferences';
beforeEach(() => localStorage.clear());
describe('appearance preference external store', () => {
 it('loads stored preferences and applies them to the document', () => {
  localStorage.setItem(key, JSON.stringify({ fontSize: 'lg', reduceMotion: true, viewMode: 'compact', maxContentWidth: 'wide' }));
  const { result } = renderHook(usePreferences);
  expect(result.current.isLoaded).toBe(true);expect(result.current.preferences.fontSize).toBe('lg');expect(document.documentElement).toHaveClass('theme-font-lg', 'reduce-motion');
 });
 it('notifies all subscribers in the same window and persists changes', () => {
  const first = renderHook(usePreferences), second = renderHook(usePreferences);
  act(() => first.result.current.updateViewMode('compact'));
  expect(second.result.current.preferences.viewMode).toBe('compact');expect(JSON.parse(localStorage.getItem(key)!).viewMode).toBe('compact');
  act(() => second.result.current.resetToDefaults());expect(first.result.current.preferences.viewMode).toBe('comfortable');
 });
 it('receives changes from another tab without overwriting them on mount', () => {
  const { result } = renderHook(usePreferences);
  act(() => { localStorage.setItem(key, JSON.stringify({ fontSize: 'xl' }));window.dispatchEvent(new StorageEvent('storage', { key })); });
  expect(result.current.preferences.fontSize).toBe('xl');expect(document.documentElement).toHaveClass('theme-font-xl');
 });
 it('ignores malformed or unsupported persisted values', () => {
  localStorage.setItem(key, JSON.stringify({ fontSize: 'injected', reduceMotion: 'yes', viewMode: 'unknown', maxContentWidth: 'unknown' }));
  const { result } = renderHook(usePreferences);expect(result.current.preferences).toEqual({ fontSize: 'base', reduceMotion: false, viewMode: 'comfortable', maxContentWidth: 'normal' });
 });
});
