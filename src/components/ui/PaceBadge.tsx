/**
 * Vision — Discreet pace badge
 * Author: saulgabriel
 */

import type { GoalPaceStatus } from '../../types';

const STYLES: Record<GoalPaceStatus, string> = {
  'No ritmo': 'border-accent/30 text-accent',
  Acelerar: 'border-danger/30 text-danger',
  'Concluída': 'border-milestone/40 text-milestone',
};

export function PaceBadge({ status }: { status: GoalPaceStatus }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-[4px] border px-1.5 py-0.5 font-mono text-[10px] uppercase leading-none tracking-[0.1em] ${STYLES[status]}`}
    >
      <span aria-hidden="true" className="h-1 w-1 bg-current" />
      {status}
    </span>
  );
}
