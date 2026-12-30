/**
 * Vision — Board Page (Vision Board)
 * Author: saulgabriel
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { AporteModal } from '../components/board/AporteModal';
import { EmptyBoard } from '../components/board/EmptyBoard';
import { GoalCard } from '../components/board/GoalCard';
import { GoalDrawer } from '../components/board/GoalDrawer';
import { MilestoneMemoryModal } from '../components/board/MilestoneMemoryModal';
import { SynthesisStrip } from '../components/board/SynthesisStrip';
import { useApp } from '../components/AppContext';
import { useData } from '../components/DataContext';
import { useToast } from '../components/Toast';
import {
  InlineConfirm,
  PageHeader,
  PageTransition,
  buttonClass,
} from '../components/ui';
import {
  calculateConsolidatedProgress2027,
  calculateGoalMetrics,
  calculateRequiredMonthlyContribution,
  getYearEndMonth,
  isGoalCompleted,
  isMonetaryGoal,
  parseYearMonth,
  resolveGoalType,
  toFriendlyError,
} from '../utils';
import type { VisionGoal } from '../types';

type DrawerState = { mode: 'create' } | { mode: 'edit'; goalId: string } | null;
type BoardFilter = 'todos' | 'financeiro' | 'vida' | 'wishlist';

const IMMERSION_STORAGE_KEY = 'vision:immersion';
const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const BOARD_GRID_VARIANTS = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.045,
    },
  },
};

const BOARD_CARD_VARIANTS = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.28, ease: EASE },
  },
  exit: {
    opacity: 0,
    scale: 0.98,
    transition: { duration: 0.18, ease: EASE },
  },
};

const BOARD_FILTERS: readonly { value: BoardFilter; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'financeiro', label: 'Financeiro' },
  { value: 'vida', label: 'Vida & Hábitos' },
  { value: 'wishlist', label: 'Wishlist' },
] as const;

function readStoredImmersion(): boolean {
  try {
    return localStorage.getItem(IMMERSION_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

function matchesFilter(goal: VisionGoal, filter: BoardFilter): boolean {
  if (filter === 'todos') return true;
  if (filter === 'wishlist') return goal.category === 'wishlist';
  const type = resolveGoalType(goal);
  if (filter === 'vida') return type === 'contador' || type === 'marco';
  return type === 'financeiro' && goal.category !== 'wishlist';
}

export function BoardPage() {
  const { pendingBoardAction, consumeBoardAction } = useApp();
  const {
    goals,
    loading,
    error,
    referenceMonth,
    loadDemoGoals,
    removeDemoGoals,
    incrementGoalCount,
    toggleGoalCompleted,
  } = useData();
  const { notify } = useToast();
  const [drawer, setDrawer] = useState<DrawerState>(null);
  const [aporteGoalId, setAporteGoalId] = useState<string | null>(null);
  const [celebratedGoal, setCelebratedGoal] = useState<VisionGoal | null>(null);
  const [filter, setFilter] = useState<BoardFilter>('todos');
  const [immersionMode, setImmersionMode] = useState<boolean>(readStoredImmersion);
  const [demoBusy, setDemoBusy] = useState(false);
  const [confirmRemoveDemo, setConfirmRemoveDemo] = useState(false);

  const toggleImmersion = useCallback(() => {
    setImmersionMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(IMMERSION_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  // Optional keyboard shortcut: Shift + I toggles Immersion Mode outside inputs
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.shiftKey &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        event.key.toLowerCase() === 'i' &&
        !isEditableTarget(event.target)
      ) {
        event.preventDefault();
        toggleImmersion();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleImmersion]);

  const activeGoals = useMemo(() => goals.filter((g) => !g.archived), [goals]);
  const filterCounts = useMemo<Record<BoardFilter, number>>(
    () => ({
      todos: activeGoals.length,
      financeiro: activeGoals.filter((g) => matchesFilter(g, 'financeiro')).length,
      vida: activeGoals.filter((g) => matchesFilter(g, 'vida')).length,
      wishlist: activeGoals.filter((g) => matchesFilter(g, 'wishlist')).length,
    }),
    [activeGoals],
  );
  const visibleGoals = useMemo(
    () =>
      immersionMode
        ? activeGoals
        : activeGoals.filter((g) => matchesFilter(g, filter)),
    [activeGoals, filter, immersionMode],
  );
  const metricsById = useMemo(
    () => new Map(activeGoals.map((g) => [g.id, calculateGoalMetrics(g, referenceMonth)])),
    [activeGoals, referenceMonth],
  );
  const summary = useMemo(
    () => calculateConsolidatedProgress2027(activeGoals, referenceMonth),
    [activeGoals, referenceMonth],
  );
  const requiredUntilDec = calculateRequiredMonthlyContribution(
    summary.totalTargetCents,
    summary.totalTargetCents - summary.totalRemainingCents,
    getYearEndMonth(parseYearMonth(referenceMonth).year),
    referenceMonth,
  );

  const drawerGoal =
    drawer?.mode === 'edit' ? (activeGoals.find((g) => g.id === drawer.goalId) ?? null) : null;
  const drawerPosition =
    drawer?.mode === 'edit'
      ? activeGoals.findIndex((g) => g.id === drawer.goalId) + 1
      : activeGoals.length + 1;
  const aporteGoal = aporteGoalId
    ? (activeGoals.find((g) => g.id === aporteGoalId && isMonetaryGoal(g)) ?? null)
    : null;
  const hasDemo = activeGoals.some((g) => g.demo);

  // Consume actions dispatched from the Command Palette (create goal / open goal / quick aporte)
  useEffect(() => {
    if (!pendingBoardAction || loading) return;
    const action = pendingBoardAction;
    consumeBoardAction();
    if (action.type === 'create-goal') {
      setDrawer({ mode: 'create' });
    } else if (action.type === 'open-goal') {
      setDrawer({ mode: 'edit', goalId: action.goalId });
    } else if (action.type === 'quick-aporte') {
      setAporteGoalId(action.goalId);
    }
  }, [pendingBoardAction, consumeBoardAction, loading]);

  // Close the drawer if its goal disappears (e.g. after deletion)
  useEffect(() => {
    if (drawer?.mode === 'edit' && !loading && !drawerGoal) {
      setDrawer(null);
    }
  }, [drawer, drawerGoal, loading]);

  const handleLoadDemo = async () => {
    setDemoBusy(true);
    try {
      await loadDemoGoals();
      notify('3 metas de demonstração carregadas, sem saldos pessoais.');
    } catch (err) {
      notify(toFriendlyError(err, 'Não foi possível carregar a demonstração.'), 'danger');
    } finally {
      setDemoBusy(false);
    }
  };

  const handleRemoveDemo = async () => {
    setDemoBusy(true);
    try {
      await removeDemoGoals();
      setConfirmRemoveDemo(false);
      notify('Metas de demonstração removidas.');
    } catch (err) {
      notify(toFriendlyError(err, 'Não foi possível remover a demonstração.'), 'danger');
    } finally {
      setDemoBusy(false);
    }
  };

  const handleIncrementCount = async (goal: VisionGoal) => {
    const prevCount = goal.currentCount ?? 0;
    const nextCount = prevCount + 1;
    const reachedTarget = prevCount < goal.targetCount && nextCount >= goal.targetCount;
    try {
      await incrementGoalCount(goal.id, 1);
      if (reachedTarget) {
        notify(`Meta "${goal.title}" concluída.`);
        setCelebratedGoal({
          ...goal,
          currentCount: nextCount,
          completedAt: goal.completedAt ?? new Date().toISOString(),
        });
      }
    } catch (err) {
      notify(toFriendlyError(err, 'Não foi possível atualizar o contador.'), 'danger');
    }
  };


  const handleToggleCompleted = async (goal: VisionGoal) => {
    const type = resolveGoalType(goal);
    const wasCompleted = isGoalCompleted(goal);
    try {
      await toggleGoalCompleted(goal.id);
      const isWishlist =
        goal.category === 'wishlist' && type === 'financeiro' && goal.targetCents === 0;
      notify(
        wasCompleted
          ? isWishlist
            ? `"${goal.title}" voltou para pendente.`
            : `"${goal.title}" reaberta.`
          : isWishlist
            ? `"${goal.title}" marcada como adquirida.`
            : `"${goal.title}" concluída.`,
      );
      if (!wasCompleted) {
        setCelebratedGoal({
          ...goal,
          completedAt: new Date().toISOString(),
          checklistItems:
            type === 'marco' && goal.checklistItems.length > 0
              ? goal.checklistItems.map((item) => ({ ...item, done: true }))
              : goal.checklistItems,
        });
      }
    } catch (err) {
      notify(toFriendlyError(err, 'Não foi possível atualizar a meta.'), 'danger');
    }
  };

  return (
    <PageTransition>
      <PageHeader
        indexLabel="01 / 04"
        sectionCode="BOARD"
        title="Vision Board"
        subtitle={
          immersionMode
            ? undefined
            : 'Todas as suas metas do ano em um só lugar — financeiras, pessoais, hábitos e aquisições.'
        }
        actions={
          activeGoals.length > 0 ? (
            <>
              <button
                type="button"
                onClick={toggleImmersion}
                aria-pressed={immersionMode}
                title="Alternar Modo Imersão (Shift + I)"
                className={`inline-flex h-10 items-center justify-center gap-2 rounded-[6px] border px-3.5 text-sm font-medium transition-colors ${
                  immersionMode
                    ? 'border-accent/50 bg-accent/10 text-accent'
                    : 'border-border bg-surface-elevated/90 text-text-hero hover:bg-bg-subtle'
                }`}
              >
                {immersionMode ? (
                  <Minimize2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                )}
                <span>Imersão</span>
              </button>
              <button
                type="button"
                onClick={() => setDrawer({ mode: 'create' })}
                className={buttonClass('primary')}
              >
                + Nova meta
              </button>
            </>
          ) : undefined
        }
      />

      {error && (
        <p className="rounded-[6px] border border-danger/30 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {loading ? (
        <div className="h-64 animate-pulse rounded-[8px] border border-border bg-surface/80" />
      ) : activeGoals.length === 0 ? (
        <EmptyBoard
          onCreate={() => setDrawer({ mode: 'create' })}
          onLoadDemo={handleLoadDemo}
          busy={demoBusy}
        />
      ) : (
        <>
          <AnimatePresence initial={false}>
            {!immersionMode && (
              <motion.div
                key="board-chrome"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: EASE }}
                className="space-y-6"
              >
                {hasDemo && (
                  <AnimatePresence initial={false} mode="wait">
                    {confirmRemoveDemo ? (
                      <InlineConfirm
                        key="confirm-demo"
                        message="Remover as metas de demonstração? Metas criadas por você permanecem."
                        confirmLabel="Remover demonstração"
                        onConfirm={handleRemoveDemo}
                        onCancel={() => setConfirmRemoveDemo(false)}
                        busy={demoBusy}
                      />
                    ) : (
                      <div
                        key="demo-notice"
                        className="flex flex-col gap-2 rounded-[6px] border border-border bg-bg-subtle/90 px-4 py-3 backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between"
                      >
                        <p className="text-sm text-text-muted">
                          <span className="font-mono text-text-hero">+ </span>
                          Metas de demonstração ativas. Valores ilustrativos, sem saldos ou renda pessoais.
                        </p>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveDemo(true)}
                          className="self-start text-xs text-text-muted underline decoration-border underline-offset-4 hover:text-text-hero sm:self-auto"
                        >
                          Remover demonstração
                        </button>
                      </div>
                    )}
                  </AnimatePresence>
                )}

                <SynthesisStrip
                  summary={summary}
                  requiredUntilDecCents={requiredUntilDec}
                  referenceMonth={referenceMonth}
                />

                <div
                  role="tablist"
                  aria-label="Filtrar metas do Vision Board"
                  className="flex flex-wrap items-center gap-2"
                >
                  {BOARD_FILTERS.map((item) => {
                    const active = filter === item.value;
                    const count = filterCounts[item.value];
                    return (
                      <button
                        key={item.value}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setFilter(item.value)}
                        className={`relative inline-flex h-8 items-center gap-2 rounded-[6px] border px-3 font-mono text-[11px] uppercase tracking-[0.1em] transition-colors ${
                          active
                            ? 'border-transparent text-text-hero'
                            : 'border-border bg-surface/85 text-text-muted backdrop-blur-sm hover:border-text-muted/40 hover:text-text-hero'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="board-filter-pill"
                            aria-hidden="true"
                            transition={{ duration: 0.24, ease: EASE }}
                            className="absolute inset-0 rounded-[6px] border border-accent/50 bg-surface-elevated"
                          />
                        )}
                        <span className="relative z-10">{item.label}</span>
                        <span
                          className={`relative z-10 tabular-nums ${
                            active ? 'text-accent' : 'text-text-muted/80'
                          }`}
                        >
                          {String(count).padStart(2, '0')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {visibleGoals.length === 0 ? (
            <div className="rounded-[8px] border border-dashed border-border bg-surface/85 px-6 py-14 text-center backdrop-blur-sm">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-text-muted">
                Sem itens
              </p>
              <p className="mt-2 font-serif text-2xl text-text-hero">
                Nenhuma meta nesta categoria ainda.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setFilter('todos')}
                  className={buttonClass('secondary', 'sm')}
                >
                  Ver todas
                </button>
                <button
                  type="button"
                  onClick={() => setDrawer({ mode: 'create' })}
                  className={buttonClass('primary', 'sm')}
                >
                  + Nova meta
                </button>
              </div>
            </div>
          ) : (
            <motion.div
              variants={BOARD_GRID_VARIANTS}
              initial="hidden"
              animate="visible"
              className={`grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 ${
                immersionMode ? 'gap-7' : 'gap-6'
              }`}
            >
              <AnimatePresence mode="popLayout" initial={false}>
                {visibleGoals.map((goal) => {
                  const metrics = metricsById.get(goal.id);
                  if (!metrics) return null;
                  const position = activeGoals.findIndex((g) => g.id === goal.id) + 1;
                  return (
                    <motion.div
                      key={goal.id}
                      layout="position"
                      variants={BOARD_CARD_VARIANTS}
                      initial="hidden"
                      animate="visible"
                      exit="exit"
                      transition={{ duration: 0.28, ease: EASE }}
                      className="flex flex-col"
                    >
                      <GoalCard
                        goal={goal}
                        position={position}
                        metrics={metrics}
                        immersion={immersionMode}
                        onOpen={() => setDrawer({ mode: 'edit', goalId: goal.id })}
                        onAporte={() => setAporteGoalId(goal.id)}
                        onIncrementCount={() => handleIncrementCount(goal)}
                        onToggleCompleted={() => handleToggleCompleted(goal)}
                      />
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </motion.div>
          )}
        </>
      )}

      <AnimatePresence>
        {drawer && (drawer.mode === 'create' || drawerGoal) && (
          <GoalDrawer
            key={drawer.mode === 'create' ? 'create' : drawer.goalId}
            mode={drawer.mode}
            goal={drawerGoal}
            position={drawerPosition}
            onClose={() => setDrawer(null)}
            onRequestAporte={(goalId) => setAporteGoalId(goalId)}
            onGoalCompleted={(completed) => setCelebratedGoal(completed)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {aporteGoal && (
          <AporteModal
            key={aporteGoal.id}
            goal={aporteGoal}
            onClose={() => setAporteGoalId(null)}
            onGoalCompleted={(completed) => setCelebratedGoal(completed)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {celebratedGoal && (
          <MilestoneMemoryModal
            key={celebratedGoal.id}
            goal={celebratedGoal}
            onClose={() => setCelebratedGoal(null)}
          />
        )}
      </AnimatePresence>
    </PageTransition>
  );
}
