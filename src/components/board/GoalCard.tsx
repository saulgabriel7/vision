/**
 * Vision — Board: editorial goal card (standard + gallery immersion mode)
 * Author: saulgabriel
 */

import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check } from 'lucide-react';
import { useImageUrl } from '../../hooks/useImageUrl';
import type { GoalMetrics, VisionGoal } from '../../types';
import {
  formatGoalIndex,
  formatPercentPTBR,
  isGoalCompleted,
  isZeroTargetFinancialGoal,
  resolveGoalType,
} from '../../utils';
import { useData } from '../DataContext';
import { GoalCover, Money, PaceBadge, ProgressBar } from '../ui';

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface GoalCardProps {
  goal: VisionGoal;
  position: number;
  metrics: GoalMetrics;
  immersion?: boolean;
  onOpen: () => void;
  onAporte: () => void;
  onIncrementCount: () => Promise<void>;
  onToggleCompleted: () => Promise<void>;
}

export function GoalCard({
  goal,
  position,
  metrics,
  immersion = false,
  onOpen,
  onAporte,
  onIncrementCount,
  onToggleCompleted,
}: GoalCardProps) {
  const { generatingCoverGoalIds } = useData();
  const coverUrl = useImageUrl(goal.imageId);
  const isGeneratingCover = !coverUrl && generatingCoverGoalIds.has(goal.id);
  const [actionBusy, setActionBusy] = useState(false);

  const goalType = resolveGoalType(goal);
  const zeroTargetFinancial = isZeroTargetFinancialGoal(goal);
  const isWishlistCategory = goal.category === 'wishlist';
  const completed = isGoalCompleted(goal);
  const completedByProgress =
    (goalType === 'financeiro' &&
      goal.targetCents > 0 &&
      goal.currentCents >= goal.targetCents) ||
    (goalType === 'contador' &&
      (goal.currentCount ?? 0) >= Math.max(1, goal.targetCount ?? 1));
  const completionLocked = completed && completedByProgress && !goal.completedAt;

  const runQuickAction = async (fn: () => Promise<void>) => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      await fn();
    } finally {
      setActionBusy(false);
    }
  };

  if (immersion) {
    return (
      <article className="group h-full overflow-hidden rounded-[8px] border border-border/80 bg-surface/90 backdrop-blur-[2px] transition-colors hover:border-text-muted/45">
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Abrir detalhes da meta ${goal.title}`}
          className="flex h-full w-full cursor-pointer flex-col text-left"
        >
          <div className="border-b border-border/60">
            <GoalCover
              url={coverUrl}
              category={goal.category}
              generating={isGeneratingCover}
              zoomOnHover
            />
          </div>
          <div className="flex flex-1 flex-col gap-1.5 px-5 py-4">
            <h3 className="line-clamp-2 font-serif text-[1.75rem] leading-[1.08] tracking-tight text-text-hero">
              {goal.title}
            </h3>
            {goal.subtitle && (
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-text-muted">
                {goal.subtitle}
              </p>
            )}
          </div>
        </button>
      </article>
    );
  }

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-[8px] border border-border bg-surface/90 backdrop-blur-[2px] transition-colors hover:border-text-muted/40">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <span className="truncate font-mono text-[11px] uppercase tracking-[0.12em] text-text-muted tabular-nums">
          {formatGoalIndex(position, goal)}
        </span>
        <PaceBadge status={metrics.status} />
      </div>

      <button
        type="button"
        onClick={onOpen}
        aria-label={`Abrir detalhes da meta ${goal.title}`}
        className="block w-full cursor-pointer text-left"
      >
        <div className="border-y border-border">
          <GoalCover
            url={coverUrl}
            category={goal.category}
            generating={isGeneratingCover}
            zoomOnHover
          />
        </div>
        <div className="px-4 pt-4">
          <h3 className="line-clamp-2 font-serif text-[1.7rem] leading-[1.08] tracking-tight text-text-hero">
            {goal.title}
          </h3>
          {goal.subtitle && (
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-text-muted">
              {goal.subtitle}
            </p>
          )}
        </div>
      </button>

      <div className="mt-auto space-y-3 px-4 pb-3.5 pt-5">
        <ProgressBar percent={metrics.progressPercent} label={`Progresso de ${goal.title}`} />

        {goalType === 'contador' ? (
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-text-muted">
                <span>Progresso</span>
                <span className="text-text-hero tabular-nums">
                  {formatPercentPTBR(metrics.progressPercent)}
                </span>
              </div>
              <div className="mt-1 truncate font-mono text-sm tabular-nums">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={goal.currentCount}
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.18, ease: EASE }}
                    className="inline-block text-text-hero"
                  >
                    {goal.currentCount}
                  </motion.span>
                </AnimatePresence>
                <span className="text-text-muted"> / {goal.targetCount}</span>
                {goal.unitLabel && (
                  <span className="text-text-muted"> {goal.unitLabel}</span>
                )}
              </div>
            </div>
            {!completed && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                transition={{ duration: 0.12, ease: EASE }}
                onClick={() => void runQuickAction(onIncrementCount)}
                disabled={actionBusy}
                aria-label={`Incrementar progresso de ${goal.title}`}
                className="h-8 shrink-0 rounded-[6px] border border-border bg-surface-elevated px-3 font-mono text-xs font-medium text-text-hero transition-colors hover:border-accent hover:text-accent disabled:opacity-50 tabular-nums"
              >
                +1
              </motion.button>
            )}
          </div>
        ) : goalType === 'marco' ? (
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-text-muted">
                <span>Marco</span>
                <span className="text-text-hero tabular-nums">
                  {formatPercentPTBR(metrics.progressPercent)}
                </span>
              </div>
              <div className="mt-1 truncate font-mono text-sm text-text-muted">
                {completed ? 'Concluída' : 'Em andamento'}
              </div>
            </div>
          </div>
        ) : zeroTargetFinancial ? (
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-text-muted">
                <span>
                  {isWishlistCategory
                    ? completed
                      ? 'Adquirida'
                      : 'Aquisição'
                    : completed
                      ? 'Concluída'
                      : 'Valor aberto'}
                </span>
                <span className="text-text-hero tabular-nums">
                  {formatPercentPTBR(metrics.progressPercent)}
                </span>
              </div>
              <div className="mt-1 truncate font-mono text-sm text-text-muted">
                {completed
                  ? isWishlistCategory
                    ? 'Meta conquistada'
                    : 'Concluída'
                  : 'Sem valor definido'}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-text-muted">
                <span>Reservado / Meta</span>
                <span className="text-text-hero tabular-nums">
                  {formatPercentPTBR(metrics.progressPercent)}
                </span>
              </div>
              <div className="mt-1 truncate text-sm">
                <Money cents={goal.currentCents} className="text-text-hero" />
                <span className="font-mono text-text-muted"> / </span>
                <Money cents={goal.targetCents} className="text-text-muted" />
              </div>
            </div>
            {!completed && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                transition={{ duration: 0.12, ease: EASE }}
                onClick={onAporte}
                className="h-8 shrink-0 rounded-[6px] border border-border bg-surface-elevated px-3 text-xs font-medium text-text-hero transition-colors hover:border-accent hover:text-accent"
              >
                + Aportar
              </motion.button>
            )}
          </div>
        )}

        {/* Discreet hairline quick actions: Abrir referência & Concluir */}
        <div className="flex items-center justify-between gap-2 border-t border-border/80 pt-2.5">
          <button
            type="button"
            onClick={onOpen}
            className="inline-flex h-7 items-center gap-1 rounded-[6px] px-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-text-muted transition-colors hover:text-text-hero"
          >
            <span>+ Ver referência</span>
          </button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            transition={{ duration: 0.12, ease: EASE }}
            onClick={() => void runQuickAction(onToggleCompleted)}
            disabled={actionBusy || completionLocked}
            aria-pressed={completed}
            title={
              completionLocked
                ? 'Meta atingiu 100% do progresso'
                : completed
                  ? 'Reabrir meta'
                  : 'Concluir meta'
            }
            className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-[6px] border px-2.5 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors disabled:opacity-60 ${
              completed
                ? 'border-milestone/45 bg-milestone/10 text-milestone hover:border-milestone'
                : 'border-border bg-surface-elevated text-text-muted hover:border-accent hover:text-accent'
            }`}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={completed ? 'done' : 'open'}
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.85 }}
                transition={{ duration: 0.16, ease: EASE }}
                className="inline-flex items-center gap-1"
              >
                <Check aria-hidden="true" className="h-3 w-3" strokeWidth={1.75} />
                <span>{completed ? 'Concluída' : 'Concluir'}</span>
              </motion.span>
            </AnimatePresence>
          </motion.button>
        </div>
      </div>
    </article>
  );
}
