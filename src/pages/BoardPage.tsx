/**
 * Vision — Board Page (Vision Board 2027)
 * Author: saulgabriel
 */

import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { AporteModal } from '../components/board/AporteModal';
import { EmptyBoard } from '../components/board/EmptyBoard';
import { GoalCard } from '../components/board/GoalCard';
import { GoalDrawer } from '../components/board/GoalDrawer';
import { SynthesisStrip } from '../components/board/SynthesisStrip';
import { useApp } from '../components/AppContext';
import { useData } from '../components/DataContext';
import { useToast } from '../components/Toast';
import { InlineConfirm, PageHeader, PageTransition, buttonClass } from '../components/ui';
import {
  DEFAULT_END_MONTH,
  calculateConsolidatedProgress2027,
  calculateGoalMetrics,
  calculateRequiredMonthlyContribution,
} from '../utils';

type DrawerState = { mode: 'create' } | { mode: 'edit'; goalId: string } | null;

export function BoardPage() {
  const { pendingBoardAction, consumeBoardAction } = useApp();
  const { goals, loading, error, referenceMonth, loadDemoGoals, removeDemoGoals } = useData();
  const { notify } = useToast();
  const [drawer, setDrawer] = useState<DrawerState>(null);
  const [aporteGoalId, setAporteGoalId] = useState<string | null>(null);
  const [demoBusy, setDemoBusy] = useState(false);
  const [confirmRemoveDemo, setConfirmRemoveDemo] = useState(false);

  const activeGoals = useMemo(() => goals.filter((g) => !g.archived), [goals]);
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
    DEFAULT_END_MONTH,
    referenceMonth,
  );

  const drawerGoal =
    drawer?.mode === 'edit' ? (activeGoals.find((g) => g.id === drawer.goalId) ?? null) : null;
  const drawerPosition =
    drawer?.mode === 'edit'
      ? activeGoals.findIndex((g) => g.id === drawer.goalId) + 1
      : activeGoals.length + 1;
  const aporteGoal = aporteGoalId ? (activeGoals.find((g) => g.id === aporteGoalId) ?? null) : null;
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
      notify(err instanceof Error ? err.message : 'Falha ao carregar demonstração.', 'danger');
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
      notify(err instanceof Error ? err.message : 'Falha ao remover demonstração.', 'danger');
    } finally {
      setDemoBusy(false);
    }
  };

  return (
    <PageTransition>
      <PageHeader
        indexLabel="01 / 04"
        sectionCode="BOARD"
        title="Vision Board 2027"
        subtitle="Cada meta com imagem, valor, prazo e propósito. O progresso nasce apenas dos aportes sincronizados na sua conta."
        actions={
          activeGoals.length > 0 ? (
            <button
              type="button"
              onClick={() => setDrawer({ mode: 'create' })}
              className={buttonClass('primary')}
            >
              + Nova meta
            </button>
          ) : undefined
        }
      />

      {error && (
        <p className="rounded-[6px] border border-danger/30 px-4 py-3 text-sm text-danger">{error}</p>
      )}

      {loading ? (
        <div className="h-64 animate-pulse rounded-[8px] border border-border bg-surface" />
      ) : activeGoals.length === 0 ? (
        <EmptyBoard
          onCreate={() => setDrawer({ mode: 'create' })}
          onLoadDemo={handleLoadDemo}
          busy={demoBusy}
        />
      ) : (
        <>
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
                  className="flex flex-col gap-2 rounded-[6px] border border-border bg-bg-subtle px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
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

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
            {activeGoals.map((goal, index) => {
              const metrics = metricsById.get(goal.id);
              if (!metrics) return null;
              return (
                <GoalCard
                  key={goal.id}
                  goal={goal}
                  position={index + 1}
                  metrics={metrics}
                  onOpen={() => setDrawer({ mode: 'edit', goalId: goal.id })}
                  onAporte={() => setAporteGoalId(goal.id)}
                />
              );
            })}
          </div>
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
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {aporteGoal && (
          <AporteModal
            key={aporteGoal.id}
            goal={aporteGoal}
            onClose={() => setAporteGoalId(null)}
          />
        )}
      </AnimatePresence>
    </PageTransition>
  );
}
