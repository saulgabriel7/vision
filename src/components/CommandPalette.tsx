/**
 * Vision — Command Palette (Cmd+K / Ctrl+K)
 * Author: saulgabriel
 */

import { useEffect, useId, useMemo, useRef, useState, type ComponentType } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ArrowLeftRight,
  ArrowUpRight,
  CornerDownLeft,
  Eye,
  EyeOff,
  LayoutGrid,
  Moon,
  Plus,
  Search,
  Sun,
  Wallet,
} from 'lucide-react';
import { useDialogBehavior } from '../hooks/useDialogBehavior';
import { formatGoalIndex, getCategoryOption, isMonetaryGoal, resolveGoalType } from '../utils';
import { useApp } from './AppContext';
import { useData } from './DataContext';

type CommandGroup = 'Navegação' | 'Ações rápidas' | 'Metas' | 'Aporte rápido';

interface CommandItem {
  id: string;
  group: CommandGroup;
  title: string;
  meta?: string;
  keywords: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  shortcut?: string;
  run: () => void;
}

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function CommandPalette() {
  const { isPaletteOpen, closePalette } = useApp();

  return (
    <AnimatePresence>
      {isPaletteOpen && <CommandPaletteDialog onClose={closePalette} />}
    </AnimatePresence>
  );
}

function CommandPaletteDialog({ onClose }: { onClose: () => void }) {
  const {
    theme,
    toggleTheme,
    privacyMode,
    togglePrivacyMode,
    setActiveTab,
    triggerBoardAction,
  } = useApp();
  const { goals } = useData();

  const panelRef = useRef<HTMLDivElement>(null);
  const activeItemRef = useRef<HTMLButtonElement | null>(null);
  const headingId = useId();
  const inputId = useId();

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useDialogBehavior(panelRef, onClose);

  const activeGoals = useMemo(() => goals.filter((g) => !g.archived), [goals]);

  const commands = useMemo<CommandItem[]>(() => {
    const base: CommandItem[] = [
      {
        id: 'nav-board',
        group: 'Navegação',
        title: 'Ir para Board',
        meta: '01 / 04',
        keywords: 'board vision metas galeria inicio',
        icon: LayoutGrid,
        run: () => setActiveTab('board'),
      },
      {
        id: 'nav-caixa',
        group: 'Navegação',
        title: 'Ir para Caixa',
        meta: '02 / 04',
        keywords: 'caixa faturamento receita entradas aportes lancamentos',
        icon: Wallet,
        run: () => setActiveTab('caixa'),
      },
      {
        id: 'nav-ritmo',
        group: 'Navegação',
        title: 'Ir para Ritmo',
        meta: '03 / 04',
        keywords: 'ritmo meses mais movimentados faturamento ranking mapa ano',
        icon: Activity,
        run: () => setActiveTab('ritmo'),
      },
      {
        id: 'nav-sync',
        group: 'Navegação',
        title: 'Ir para Sync',
        meta: '04 / 04',
        keywords: 'sync backup icloud exportar importar snapshot json',
        icon: ArrowLeftRight,
        run: () => setActiveTab('sync'),
      },
      {
        id: 'act-new-goal',
        group: 'Ações rápidas',
        title: 'Criar nova meta',
        keywords: 'nova meta criar adicionar objetivo board',
        icon: Plus,
        run: () => triggerBoardAction({ type: 'create-goal' }),
      },
      {
        id: 'act-theme',
        group: 'Ações rápidas',
        title:
          theme === 'light'
            ? 'Alternar para Dark Nature'
            : 'Alternar para Light Editorial',
        meta: theme === 'light' ? 'Light Editorial' : 'Dark Nature',
        keywords: 'tema escuro claro dark light editorial nature',
        icon: theme === 'light' ? Moon : Sun,
        run: toggleTheme,
      },
      {
        id: 'act-privacy',
        group: 'Ações rápidas',
        title: privacyMode
          ? 'Desativar Modo Privacidade'
          : 'Ativar Modo Privacidade',
        keywords: 'privacidade ocultar blur valores esconder dinheiro',
        icon: privacyMode ? Eye : EyeOff,
        shortcut: 'Shift+P',
        run: togglePrivacyMode,
      },
    ];

    const goalOpenItems: CommandItem[] = activeGoals.map((goal, index) => ({
      id: `goal-open-${goal.id}`,
      group: 'Metas',
      title: goal.title,
      meta: formatGoalIndex(index + 1, goal),
      keywords: `${goal.title} ${goal.category} ${getCategoryOption(goal.category).label} ${resolveGoalType(goal)} ${goal.unitLabel ?? ''} ${goal.subtitle ?? ''} abrir meta detalhe`,
      icon: ArrowUpRight,
      run: () => triggerBoardAction({ type: 'open-goal', goalId: goal.id }),
    }));

    const goalAporteItems: CommandItem[] = activeGoals
      .filter(isMonetaryGoal)
      .map((goal) => ({
        id: `goal-aporte-${goal.id}`,
        group: 'Aporte rápido',
        title: `Aportar em ${goal.title}`,
        meta: '+ Aportar',
        keywords: `aportar aporte investir guardar deposito ${goal.title} ${goal.category} ${getCategoryOption(goal.category).label}`,
        icon: Plus,
        run: () => triggerBoardAction({ type: 'quick-aporte', goalId: goal.id }),
      }));

    return [...base, ...goalOpenItems, ...goalAporteItems];
  }, [activeGoals, theme, privacyMode, setActiveTab, triggerBoardAction, toggleTheme, togglePrivacyMode]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return commands;
    return commands.filter(
      (item) =>
        item.title.toLowerCase().includes(normalized) ||
        item.group.toLowerCase().includes(normalized) ||
        item.keywords.toLowerCase().includes(normalized) ||
        (item.meta?.toLowerCase().includes(normalized) ?? false),
    );
  }, [commands, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    activeItemRef.current?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const execute = (item: CommandItem) => {
    onClose();
    item.run();
  };

  // Group filtered items preserving display order
  const grouped = useMemo(() => {
    const groups: { name: CommandGroup; items: { item: CommandItem; flatIndex: number }[] }[] = [];
    let flatIndex = 0;
    for (const item of filtered) {
      let group = groups.find((g) => g.name === item.group);
      if (!group) {
        group = { name: item.group, items: [] };
        groups.push(group);
      }
      group.items.push({ item, flatIndex });
      flatIndex += 1;
    }
    return groups;
  }, [filtered]);

  return (
    <div className="fixed inset-0 z-[65] flex items-start justify-center px-4 pt-[10dvh] sm:pt-[14dvh]">
      <motion.div
        aria-hidden="true"
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
        onClick={onClose}
      />

      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        tabIndex={-1}
        initial={{ opacity: 0, y: -8, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -6, scale: 0.99 }}
        transition={{ duration: 0.18, ease: EASE }}
        className="relative flex max-h-[70dvh] w-full max-w-xl flex-col overflow-hidden rounded-[8px] border border-border bg-surface shadow-[0_24px_64px_-24px_rgba(0,0,0,0.45)] focus:outline-none"
      >
        <h2 id={headingId} className="sr-only">
          Paleta de Comandos
        </h2>

        {/* Search input bar */}
        <div className="flex items-center gap-3 border-b border-border px-4">
          <Search
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-text-muted"
            strokeWidth={1.75}
          />
          <input
            id={inputId}
            type="text"
            autoComplete="off"
            spellCheck={false}
            data-autofocus=""
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                setActiveIndex((prev) =>
                  filtered.length === 0 ? 0 : (prev + 1) % filtered.length,
                );
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setActiveIndex((prev) =>
                  filtered.length === 0 ? 0 : (prev - 1 + filtered.length) % filtered.length,
                );
              } else if (event.key === 'Enter') {
                const target = filtered[activeIndex];
                if (target) {
                  event.preventDefault();
                  execute(target);
                }
              }
            }}
            placeholder="Ir para aba, meta, aporte ou ação..."
            className="h-12 w-full bg-transparent text-sm text-text-hero placeholder:text-text-muted/70 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-[4px] border border-border bg-bg px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-text-muted hover:text-text-hero"
          >
            Esc
          </button>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-2">
          {filtered.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-text-muted">
              Nenhum comando encontrado para &ldquo;{query.trim()}&rdquo;.
            </p>
          ) : (
            <div className="space-y-3">
              {grouped.map((group) => (
                <div key={group.name}>
                  <div className="px-2.5 pb-1.5 pt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-text-muted">
                    + {group.name}
                  </div>
                  <div className="space-y-0.5">
                    {group.items.map(({ item, flatIndex }) => {
                      const Icon = item.icon;
                      const isActive = flatIndex === activeIndex;
                      return (
                        <button
                          key={item.id}
                          ref={isActive ? activeItemRef : null}
                          type="button"
                          onMouseEnter={() => setActiveIndex(flatIndex)}
                          onClick={() => execute(item)}
                          className={`flex w-full items-center justify-between gap-3 rounded-[6px] px-2.5 py-2 text-left transition-colors ${
                            isActive
                              ? 'bg-bg-subtle text-text-hero'
                              : 'text-text-hero/90 hover:bg-bg-subtle/60'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Icon
                              className={`h-4 w-4 shrink-0 ${
                                isActive ? 'text-accent' : 'text-text-muted'
                              }`}
                              strokeWidth={1.75}
                            />
                            <span className="truncate text-sm">{item.title}</span>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            {item.meta && (
                              <span className="hidden font-mono text-[10px] uppercase tracking-[0.08em] text-text-muted tabular-nums sm:inline">
                                {item.meta}
                              </span>
                            )}
                            {item.shortcut && (
                              <kbd className="rounded-[4px] border border-border bg-bg px-1.5 py-0.5 font-mono text-[10px] leading-none text-text-muted tabular-nums">
                                {item.shortcut}
                              </kbd>
                            )}
                            {isActive && (
                              <CornerDownLeft
                                aria-hidden="true"
                                className="h-3.5 w-3.5 text-text-muted"
                                strokeWidth={1.75}
                              />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer hints */}
        <div className="flex items-center justify-between gap-3 border-t border-border bg-bg/60 px-4 py-2 font-mono text-[10px] text-text-muted tabular-nums">
          <span>↑↓ navegar · ↵ executar</span>
          <span>⌘K / Ctrl+K</span>
        </div>
      </motion.div>
    </div>
  );
}
