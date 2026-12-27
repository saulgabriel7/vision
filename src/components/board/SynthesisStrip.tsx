/**
 * Vision — Board: 2027 synthesis strip
 * Author: saulgabriel
 */

import type { ReactNode } from 'react';
import type { ConsolidatedProgress2027, YearMonth } from '../../types';
import { formatMonthYear, formatPercentPTBR } from '../../utils';
import { Money, ProgressBar, monoLabel } from '../ui';

interface SynthesisStripProps {
  summary: ConsolidatedProgress2027;
  requiredUntilDecCents: number;
  referenceMonth: YearMonth;
}

export function SynthesisStrip({ summary, requiredUntilDecCents, referenceMonth }: SynthesisStripProps) {
  return (
    <section
      aria-labelledby="sintese-2027"
      className="overflow-hidden rounded-[8px] border border-border bg-surface"
    >
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
        <h2 id="sintese-2027" className={`${monoLabel} flex items-center gap-2`}>
          <span aria-hidden="true" className="text-accent">+</span>
          Síntese 2027
        </h2>
        <span className={`${monoLabel} tabular-nums`}>Ref. {formatMonthYear(referenceMonth)}</span>
      </div>

      <div className="grid grid-cols-1 gap-px bg-border sm:grid-cols-3">
        <Figure
          label="Total acumulado"
          value={<Money cents={summary.totalCurrentCents} />}
          hint={`${String(summary.activeGoals).padStart(2, '0')} metas ativas · ${String(summary.completedGoals).padStart(2, '0')} concluídas`}
        />
        <Figure
          label="Meta total 2027"
          value={<Money cents={summary.totalTargetCents} />}
          hint={
            <>
              Faltam <Money cents={summary.totalRemainingCents} />
            </>
          }
        />
        <Figure
          label="Ritmo necessário até dez/2027"
          value={
            <>
              <Money cents={requiredUntilDecCents} />
              <span className="ml-1 text-sm text-text-muted">/mês</span>
            </>
          }
          hint={
            <>
              Pelos prazos individuais: <Money cents={summary.totalRequiredMonthlyCents} />/mês
            </>
          }
        />
      </div>

      <div className="border-t border-border px-5 pb-5 pt-4">
        <div className="mb-2.5 flex items-baseline justify-between font-mono text-[11px] tabular-nums text-text-muted">
          <span className="uppercase tracking-[0.12em]">Progresso consolidado</span>
          <span className="text-sm text-text-hero">
            {formatPercentPTBR(summary.overallProgressPercent)}
          </span>
        </div>
        <ProgressBar
          percent={summary.overallProgressPercent}
          ticks
          label="Progresso consolidado 2027"
        />
        <div className="relative mt-2 h-4 font-mono text-[10px] tabular-nums">
          {summary.milestones.map((milestone) => (
            <span
              key={milestone.percent}
              className={`absolute ${milestone.percent === 100 ? 'right-0' : '-translate-x-1/2'} ${
                milestone.reached ? 'text-milestone' : 'text-text-muted'
              }`}
              style={milestone.percent === 100 ? undefined : { left: `${milestone.percent}%` }}
            >
              {milestone.percent}%
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

function Figure({ label, value, hint }: { label: string; value: ReactNode; hint: ReactNode }) {
  return (
    <div className="bg-surface px-5 py-5">
      <div className={monoLabel}>{label}</div>
      <div className="mt-2.5 font-mono text-2xl font-medium tracking-tight text-text-hero tabular-nums">
        {value}
      </div>
      <div className="mt-1.5 text-xs text-text-muted">{hint}</div>
    </div>
  );
}
