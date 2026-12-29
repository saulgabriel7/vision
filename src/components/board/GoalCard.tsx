/**
 * Vision — Board: editorial goal card
 * Author: saulgabriel
 */

import { motion } from 'motion/react';
import { useImageUrl } from '../../hooks/useImageUrl';
import type { GoalMetrics, VisionGoal } from '../../types';
import { formatGoalIndex, formatPercentPTBR } from '../../utils';
import { useData } from '../DataContext';
import { GoalCover, Money, PaceBadge, ProgressBar } from '../ui';

interface GoalCardProps {
  goal: VisionGoal;
  position: number;
  metrics: GoalMetrics;
  onOpen: () => void;
  onAporte: () => void;
}

export function GoalCard({ goal, position, metrics, onOpen, onAporte }: GoalCardProps) {
  const { generatingCoverGoalIds } = useData();
  const coverUrl = useImageUrl(goal.imageId);
  const isGeneratingCover = !coverUrl && generatingCoverGoalIds.has(goal.id);

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="group flex flex-col overflow-hidden rounded-[8px] border border-border bg-surface transition-colors hover:border-text-muted/40"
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
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-text-muted">
              <span>Acumulado / Meta</span>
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
      </div>
    </motion.article>
  );
}
