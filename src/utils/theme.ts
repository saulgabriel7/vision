/**
 * Vision — Theme Controller with View Transitions API
 * Author: saulgabriel
 */

import type { ThemeMode } from '../types';

export const THEME_STORAGE_KEY = 'vision:theme';
export const PRIVACY_STORAGE_KEY = 'vision:privacy';
const LEGACY_THEME_STORAGE_KEY = 'horizonte27:theme';

const THEME_META_COLOR: Record<ThemeMode, string> = {
  light: '#F6F3EC',
  dark: '#111412',
};

export function getStoredTheme(): ThemeMode {
  try {
    const saved =
      localStorage.getItem(THEME_STORAGE_KEY) ??
      localStorage.getItem(LEGACY_THEME_STORAGE_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function applyThemeToDOM(theme: ThemeMode): void {
  if (typeof document === 'undefined') {
    return;
  }
  const color = THEME_META_COLOR[theme];
  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.style.colorScheme = theme;
  document.documentElement.style.backgroundColor = color;

  // Recreate meta[name="theme-color"] so iOS Safari standalone repaints the status bar
  document.querySelectorAll('meta[name="theme-color"]').forEach((el) => {
    el.remove();
  });
  const themeMeta = document.createElement('meta');
  themeMeta.name = 'theme-color';
  themeMeta.content = color;
  document.head.appendChild(themeMeta);

  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota / private browsing errors
  }
}

/**
 * Transitions theme smoothly using document.startViewTransition when available,
 * with a clean synchronous fallback for unsupported browsers or reduced motion.
 */
export function transitionTheme(
  nextTheme: ThemeMode,
  onCommit: (theme: ThemeMode) => void,
): void {
  const apply = () => {
    applyThemeToDOM(nextTheme);
    onCommit(nextTheme);
  };

  if (typeof document === 'undefined' || typeof window === 'undefined') {
    apply();
    return;
  }

  const prefersReducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches;

  const startTransition = Reflect.get(document, 'startViewTransition') as
    | ((cb: () => void) => unknown)
    | undefined;

  if (!prefersReducedMotion && typeof startTransition === 'function') {
    startTransition.call(document, apply);
    return;
  }

  apply();
}
