/**
 * Vision — Application UI & Preferences Context
 * Author: saulgabriel
 *
 * Manages Theme (Light Editorial / Dark Nature with View Transitions),
 * Privacy Mode (Shift + P with soft blur), Command Palette (Cmd+K / Ctrl+K),
 * Active Navigation Tab, and cross-screen board actions.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { NavTabId, ThemeMode, YearMonth } from '../types';
import {
  PRIVACY_STORAGE_KEY,
  applyThemeToDOM,
  getDefaultCashflowMonth,
  getStoredTheme,
  transitionTheme,
} from '../utils';

export type PendingBoardAction =
  | { type: 'create-goal' }
  | { type: 'open-goal'; goalId: string }
  | { type: 'quick-aporte'; goalId: string };

interface AppContextValue {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
  privacyMode: boolean;
  togglePrivacyMode: () => void;
  isPaletteOpen: boolean;
  openPalette: () => void;
  closePalette: () => void;
  togglePalette: () => void;
  pendingBoardAction: PendingBoardAction | null;
  triggerBoardAction: (action: PendingBoardAction) => void;
  consumeBoardAction: () => void;
  activeTab: NavTabId;
  setActiveTab: (tab: NavTabId) => void;
  selectedCaixaMonth: YearMonth;
  setSelectedCaixaMonth: (month: YearMonth) => void;
  openCaixaMonth: (month: YearMonth) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function getStoredPrivacyMode(): boolean {
  try {
    return localStorage.getItem(PRIVACY_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function applyPrivacyToDOM(enabled: boolean): void {
  if (typeof document === 'undefined') {
    return;
  }
  document.documentElement.setAttribute('data-privacy', String(enabled));
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(getStoredTheme);
  const [privacyMode, setPrivacyMode] = useState<boolean>(getStoredPrivacyMode);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [pendingBoardAction, setPendingBoardAction] =
    useState<PendingBoardAction | null>(null);
  const [activeTab, setActiveTab] = useState<NavTabId>('board');
  const [selectedCaixaMonth, setSelectedCaixaMonth] = useState<YearMonth>(
    () => getDefaultCashflowMonth(),
  );

  useEffect(() => {
    applyThemeToDOM(theme);
  }, [theme]);

  useEffect(() => {
    applyPrivacyToDOM(privacyMode);
  }, [privacyMode]);

  const setTheme = useCallback(
    (next: ThemeMode) => {
      if (next === theme) {
        return;
      }
      transitionTheme(next, setThemeState);
    },
    [theme],
  );

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = theme === 'light' ? 'dark' : 'light';
    transitionTheme(next, setThemeState);
  }, [theme]);

  const togglePrivacyMode = useCallback(() => {
    setPrivacyMode((prev) => {
      const next = !prev;
      applyPrivacyToDOM(next);
      try {
        localStorage.setItem(PRIVACY_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const openPalette = useCallback(() => setIsPaletteOpen(true), []);
  const closePalette = useCallback(() => setIsPaletteOpen(false), []);
  const togglePalette = useCallback(() => setIsPaletteOpen((prev) => !prev), []);

  const triggerBoardAction = useCallback((action: PendingBoardAction) => {
    setActiveTab('board');
    setPendingBoardAction(action);
  }, []);

  const consumeBoardAction = useCallback(() => {
    setPendingBoardAction(null);
  }, []);

  const openCaixaMonth = useCallback((month: YearMonth) => {
    setSelectedCaixaMonth(month);
    setActiveTab('caixa');
  }, []);

  // Global keyboard shortcuts:
  // - Cmd+K / Ctrl+K toggles Command Palette
  // - Shift+P toggles Privacy Mode (outside editable fields)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === 'k'
      ) {
        event.preventDefault();
        setIsPaletteOpen((prev) => !prev);
        return;
      }

      if (
        event.shiftKey &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        event.key.toLowerCase() === 'p' &&
        !isEditableTarget(event.target)
      ) {
        event.preventDefault();
        togglePrivacyMode();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [togglePrivacyMode]);

  const value = useMemo<AppContextValue>(
    () => ({
      theme,
      setTheme,
      toggleTheme,
      privacyMode,
      togglePrivacyMode,
      isPaletteOpen,
      openPalette,
      closePalette,
      togglePalette,
      pendingBoardAction,
      triggerBoardAction,
      consumeBoardAction,
      activeTab,
      setActiveTab,
      selectedCaixaMonth,
      setSelectedCaixaMonth,
      openCaixaMonth,
    }),
    [
      theme,
      setTheme,
      toggleTheme,
      privacyMode,
      togglePrivacyMode,
      isPaletteOpen,
      openPalette,
      closePalette,
      togglePalette,
      pendingBoardAction,
      triggerBoardAction,
      consumeBoardAction,
      activeTab,
      selectedCaixaMonth,
      openCaixaMonth,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp deve ser utilizado dentro de AppProvider.');
  }
  return ctx;
}
