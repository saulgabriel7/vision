/**
 * Vision — Adaptive Navigation Shell
 * Author: saulgabriel
 *
 * Single navigation system per device (zero duplicated bars):
 * - iPhone & iPad (<1024px / <lg): Minimal top utility header + floating iOS 27 Glass Pill Tab Bar at bottom (with integrated Search)
 * - Mac / Desktop (>=1024px / lg+): Single editorial top header with integrated pill navigation + ⌘K + Theme + Privacy (no bottom bar competing with macOS Dock)
 */

import { useEffect, type ComponentType, type ReactNode } from 'react';
import {
  Activity,
  ArrowLeftRight,
  Eye,
  EyeOff,
  LayoutGrid,
  Moon,
  Search,
  Sun,
  Wallet,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { NavTabId } from '../types';
import { useApp } from './AppContext';
import { BrandMark } from './BrandMark';

interface NavItem {
  id: NavTabId;
  label: string;
  index: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { id: 'board', label: 'Board', index: '01', icon: LayoutGrid },
  { id: 'caixa', label: 'Caixa', index: '02', icon: Wallet },
  { id: 'ritmo', label: 'Ritmo', index: '03', icon: Activity },
  { id: 'sync', label: 'Sync', index: '04', icon: ArrowLeftRight },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const {
    theme,
    setTheme,
    toggleTheme,
    privacyMode,
    togglePrivacyMode,
    openPalette,
    isPaletteOpen,
    activeTab,
    setActiveTab,
  } = useApp();

  // Clear any residual scroll offset left by iPadOS/iOS virtual keyboard after login
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  return (
    <div className="relative z-10 min-h-dvh bg-transparent text-text-hero">
      {/* ====================================================================
          TOP HEADER
          - Fixed (not sticky) so iPadOS/iOS standalone PWA never detaches it
          - Mobile & Tablet (<lg): Brand + Theme + Privacy only
          - Desktop (lg+): Brand + Single Pill Nav + ⌘K + Theme + Privacy
         ==================================================================== */}
      <header className="fixed inset-x-0 top-0 z-30 border-b border-border/80 bg-surface/90 backdrop-blur-md pt-safe">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:h-16 sm:px-6 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:px-8">
          {/* Brand Identity */}
          <button
            type="button"
            onClick={() => setActiveTab('board')}
            className="flex shrink-0 items-center justify-self-start gap-2.5 text-left transition-opacity hover:opacity-85 cursor-pointer"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-bg text-accent sm:h-9 sm:w-9">
              <BrandMark size={19} />
            </div>
            <span className="font-serif text-[22px] leading-none tracking-tight text-text-hero sm:text-2xl">
              Vision
            </span>
          </button>

          {/* Desktop Primary Navigation (lg+ ONLY — truly centered in 3-col grid) */}
          <nav
            aria-label="Navegação principal"
            className="hidden h-9 items-center gap-0.5 rounded-full border border-border bg-bg p-0.5 lg:flex lg:justify-self-center"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative flex h-full items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'text-text-hero'
                      : 'text-text-muted hover:text-text-hero'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="desktop-nav-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-0 rounded-full border border-border bg-surface-elevated shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                    />
                  )}
                  <Icon
                    className={`relative z-10 h-3.5 w-3.5 ${
                      isActive ? 'text-accent' : 'text-text-muted'
                    }`}
                    strokeWidth={1.75}
                  />
                  <span className="relative z-10 leading-none">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Utility Controls (unified h-9 pill geometry) */}
          <div className="flex shrink-0 items-center justify-self-end gap-1.5">
            {/* Desktop Command Palette Trigger (lg+ ONLY; on mobile/tablet it lives in the bottom pill bar) */}
            <button
              type="button"
              onClick={openPalette}
              aria-label="Abrir paleta de comandos (⌘K)"
              title="Buscar / Comandos (⌘K)"
              className="hidden h-9 items-center gap-1.5 rounded-full border border-border bg-bg px-3 text-xs font-medium text-text-muted transition-colors hover:bg-bg-subtle hover:text-text-hero lg:flex cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" strokeWidth={1.75} />
              <kbd className="font-mono text-[10px] leading-none text-text-muted tabular-nums">
                ⌘K
              </kbd>
            </button>

            {/* Compact Theme Button (mobile < 640px) */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Alternar tema"
              title={theme === 'light' ? 'Ativar Dark Nature' : 'Ativar Light Editorial'}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-bg text-text-muted transition-colors hover:text-text-hero sm:hidden cursor-pointer"
            >
              {theme === 'light' ? (
                <Moon className="h-3.5 w-3.5" strokeWidth={1.75} />
              ) : (
                <Sun className="h-3.5 w-3.5" strokeWidth={1.75} />
              )}
            </button>

            {/* Segmented Theme Selector (tablet & desktop >= 640px) */}
            <div
              role="group"
              aria-label="Seletor de tema"
              className="hidden h-9 items-center gap-0.5 rounded-full border border-border bg-bg p-0.5 sm:flex"
            >
              <button
                type="button"
                onClick={() => setTheme('light')}
                aria-pressed={theme === 'light'}
                title="Light Editorial"
                className={`flex h-full items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                  theme === 'light'
                    ? 'border border-border bg-surface-elevated text-text-hero shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                    : 'border border-transparent text-text-muted hover:text-text-hero'
                }`}
              >
                <Sun className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span className="leading-none">Editorial</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                aria-pressed={theme === 'dark'}
                title="Dark Nature"
                className={`flex h-full items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                  theme === 'dark'
                    ? 'border border-border bg-surface-elevated text-text-hero shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                    : 'border border-transparent text-text-muted hover:text-text-hero'
                }`}
              >
                <Moon className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span className="leading-none">Nature</span>
              </button>
            </div>

            {/* Privacy Mode Button */}
            <button
              type="button"
              onClick={togglePrivacyMode}
              aria-pressed={privacyMode}
              aria-label="Alternar Modo Privacidade (⇧P)"
              title="Alternar Modo Privacidade (Shift + P)"
              className={`flex h-8 w-8 items-center justify-center gap-1.5 rounded-full border text-xs font-medium transition-colors sm:h-9 sm:w-auto sm:px-3 cursor-pointer ${
                privacyMode
                  ? 'border-accent bg-accent text-accent-contrast'
                  : 'border-border bg-bg text-text-muted hover:bg-bg-subtle hover:text-text-hero'
              }`}
            >
              {privacyMode ? (
                <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} />
              ) : (
                <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
              )}
              <span className="hidden leading-none xl:inline">Privacidade</span>
              <kbd
                className={`hidden font-mono text-[10px] leading-none tabular-nums sm:inline ${
                  privacyMode ? 'text-accent-contrast/80' : 'text-text-muted'
                }`}
              >
                ⇧P
              </kbd>
            </button>
          </div>
        </div>
      </header>

      {/* ====================================================================
          MAIN CONTENT VIEWPORT
         ==================================================================== */}
      <main className="mx-auto max-w-6xl px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-[calc(3.5rem+env(safe-area-inset-top)+1.25rem)] sm:px-6 sm:pb-32 sm:pt-[calc(4rem+env(safe-area-inset-top)+2rem)] lg:px-8 lg:pb-12 lg:pt-[calc(4rem+env(safe-area-inset-top)+2.5rem)]">
        {children}
      </main>

      {/* ====================================================================
          FLOATING GLASS PILL TAB BAR (Mobile & Tablet ONLY: <1024px / lg:hidden)
          iOS 27 Pattern: 4 primary tabs + integrated Search (⌘K) in one capsule
         ==================================================================== */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-3 pb-safe-float lg:hidden">
        <nav
          aria-label="Navegação principal"
          className="glass-tab-bar pointer-events-auto flex w-full max-w-[440px] items-center justify-between gap-0.5 rounded-full p-1.5 sm:w-auto sm:max-w-none sm:gap-1"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id && !isPaletteOpen;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex flex-1 flex-col items-center justify-center gap-1 rounded-full px-2 py-2.5 text-[10.5px] font-medium transition-colors sm:flex-none sm:min-w-[78px] sm:px-4 sm:py-2 sm:text-[11px] cursor-pointer ${
                  isActive
                    ? 'text-accent'
                    : 'text-text-muted hover:text-text-hero'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="floating-tab-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="glass-tab-pill absolute inset-0 rounded-full"
                  />
                )}
                <Icon
                  className="relative z-10 h-[18px] w-[18px] sm:h-[19px] sm:w-[19px]"
                  strokeWidth={isActive ? 2.1 : 1.75}
                />
                <span className="relative z-10 leading-none tracking-[0.01em]">
                  {item.label}
                </span>
              </button>
            );
          })}

          {/* Integrated Search Tab (opens ⌘K Command Palette) */}
          <button
            type="button"
            onClick={openPalette}
            aria-label="Buscar ou abrir paleta de comandos (⌘K)"
            title="Buscar / Comandos (⌘K)"
            className={`relative flex flex-1 flex-col items-center justify-center gap-1 rounded-full px-2 py-2.5 text-[10.5px] font-medium transition-colors sm:flex-none sm:min-w-[78px] sm:px-4 sm:py-2 sm:text-[11px] cursor-pointer ${
              isPaletteOpen
                ? 'text-accent'
                : 'text-text-muted hover:text-text-hero'
            }`}
          >
            {isPaletteOpen && (
              <motion.span
                layoutId="floating-tab-pill"
                transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                className="glass-tab-pill absolute inset-0 rounded-full"
              />
            )}
            <Search
              className="relative z-10 h-[18px] w-[18px] sm:h-[19px] sm:w-[19px]"
              strokeWidth={isPaletteOpen ? 2.1 : 1.75}
            />
            <span className="relative z-10 leading-none tracking-[0.01em]">
              Buscar
            </span>
          </button>
        </nav>
      </div>
    </div>
  );
}
