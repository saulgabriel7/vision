/**
 * Vision — Board: editorial goal card (standard + gallery immersion mode)
 * Author: saulgabriel
 */

import { useState } from 'react';
import { motion } from 'motion/react';
import { Check } from 'lucide-react';
import { useImageUrl } from '../../hooks/useImageUrl';
import type { GoalMetrics, VisionGoal } from '../../types';
import {
  formatGoalIndex,
  formatPercentPTBR,
  getChecklistProgress,
  isGoalCompleted,
  isWishlistNoPrice,
  resolveGoalType,
} from '../../utils';
import { useData } from '../DataContext';
import { GoalCover, Money, PaceBadge, ProgressBar } from '../ui';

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
  const wishlistNoPrice = isWishlistNoPrice(goal);
  const completed = isGoalCompleted(goal);
  const checklist = getChecklistProgress(goal);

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
      <motion.article
        layout="position"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="group overflow-hidden rounded-[8px] border border-border/80 bg-surface/90 backdrop-blur-[2px] transition-colors hover:border-text-muted/45"
      >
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
            />
          </div>
          <div className="flex flex-1 flex-col gap-1.5 px-5 py-4">
            <h3 className="line-clamp-2 font-serif text-[1.75rem] leading-[1.08] tracking-tight text-text-hero">
              {goal.title}
            </h3>
            {goal.subtitle ? (
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-text-muted">
                {goal.subtitle}
              </p>
            ) : goal.why ? (
              <p className="line-clamp-2 text-xs leading-relaxed text-text-muted">
                {goal.why}
              </p>
            ) : null}
          </div>
        </button>
      </motion.article>
    );
  }

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="group flex flex-col overflow-hidden rounded-[8px] border border-border bg-surface/90 backdrop-blur-[2px] transition-colors hover:border-text-muted/40"
    >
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
          <GoalCover url={coverUrl} category={goal.category} generating={isGeneratingCover} />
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

      <div className="mt-auto space-y-3 px-4 pb-4 pt-5">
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
                <span className="text-text-hero">{goal.currentCount}</span>
                <span className="text-text-muted"> / {goal.targetCount}</span>
                {goal.unitLabel && (
                  <span className="text-text-muted"> {goal.unitLabel}</span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void runQuickAction(onIncrementCount)}
              disabled={actionBusy}
              aria-label={`Incrementar progresso de ${goal.title}`}
              className="h-8 shrink-0 rounded-[6px] border border-border bg-surface-elevated px-3 font-mono text-xs font-medium text-text-hero transition-colors hover:border-accent hover:text-accent disabled:opacity-50 tabular-nums"
            >
              +1
            </button>
          </div>
        ) : goalType === 'marco' ? (
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-text-muted">
                <span className="tabular-nums">
                  {checklist.total > 0 ? `${checklist.done} / ${checklist.total} etapas` : 'Marco'}
                </span>
                <span className="text-text-hero tabular-nums">
                  {formatPercentPTBR(metrics.progressPercent)}
                </span>
              </div>
              <div className="mt-1 truncate font-mono text-sm text-text-muted">
                {completed
                  ? 'Concluída'
                  : checklist.total > 0
                    ? `${checklist.total - checklist.done} ${checklist.total - checklist.done === 1 ? 'etapa pendente' : 'etapas pendentes'}`
                    : 'Em andamento'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void runQuickAction(onToggleCompleted)}
              disabled={actionBusy}
              aria-pressed={completed}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[6px] border px-3 text-xs font-medium transition-colors disabled:opacity-50 ${
                completed
                  ? 'border-milestone/50 bg-milestone/10 text-milestone hover:border-milestone'
                  : 'border-border bg-surface-elevated text-text-hero hover:border-accent hover:text-accent'
              }`}
            >
              {completed && <Check className="h-3.5 w-3.5" strokeWidth={1.75} />}
              {completed ? 'Concluída' : 'Concluir'}
            </button>
          </div>
        ) : wishlistNoPrice ? (
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-text-muted">
                <span>{completed ? 'Adquirida' : 'Pendente'}</span>
                <span className="text-text-hero tabular-nums">
                  {formatPercentPTBR(metrics.progressPercent)}
                </span>
              </div>
              <div className="mt-1 truncate font-mono text-sm text-text-muted">
                {completed ? 'Meta conquistada' : 'Sem valor definido'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void runQuickAction(onToggleCompleted)}
              disabled={actionBusy}
              aria-pressed={completed}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[6px] border px-3 text-xs font-medium transition-colors disabled:opacity-50 ${
                completed
                  ? 'border-milestone/50 bg-milestone/10 text-milestone hover:border-milestone'
                  : 'border-border bg-surface-elevated text-text-hero hover:border-accent hover:text-accent'
              }`}
            >
              {completed && <Check className="h-3.5 w-3.5" strokeWidth={1.75} />}
              {completed ? 'Adquirida' : 'Marcar adquirida'}
            </button>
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
            <button
              type="button"
              onClick={onAporte}
              className="h-8 shrink-0 rounded-[6px] border border-border bg-surface-elevated px-3 text-xs font-medium text-text-hero transition-colors hover:border-accent hover:text-accent"
            >
              + Aportar
            </button>
          </div>
        )}
      </div>
    </motion.article>
  );
}
