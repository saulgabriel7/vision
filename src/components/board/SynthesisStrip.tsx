/**
 * Vision — Board: compact expandable annual synthesis strip
 * Author: saulgabriel
 */

import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import type { ConsolidatedProgress2027, YearMonth } from '../../types';
import { formatMonthYear, formatPercentPTBR, parseYearMonth } from '../../utils';
import { Money, ProgressBar, monoLabel } from '../ui';

const STORAGE_KEY = 'vision:synthesis-expanded';
const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

function readStoredExpanded(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

interface SynthesisStripProps {
  summary: ConsolidatedProgress2027;
  requiredUntilDecCents: number;
  referenceMonth: YearMonth;
}

export function SynthesisStrip({
  summary,
  requiredUntilDecCents,
  referenceMonth,
}: SynthesisStripProps) {
  const [expanded, setExpanded] = useState<boolean>(readStoredExpanded);
  const { year: refYear } = parseYearMonth(referenceMonth);
  const hasFinancialGoals = summary.financialGoals > 0;

  const toggleExpanded = () => {
    setExpanded((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const nonFinancialHint =
    summary.nonFinancialGoals > 0
      ? ` · ${String(summary.nonFinancialGoals).padStart(2, '0')} ${summary.nonFinancialGoals === 1 ? 'não financeira' : 'não financeiras'}`
      : '';

  return (
    <section
      aria-labelledby="sintese-resumo"
      className="overflow-hidden rounded-[8px] border border-border bg-surface/85 backdrop-blur-md"
    >
      {/* Compact single-row summary bar */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-4 py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5">
          <h2
            id="sintese-resumo"
            className={`${monoLabel} flex shrink-0 items-center gap-1.5`}
          >
            <span aria-hidden="true" className="text-accent">+</span>
            Visão do ano
          </h2>

          <span aria-hidden="true" className="hidden h-3.5 w-px bg-border sm:inline-block" />

          <span className="font-mono text-xs tabular-nums">
            <span className="font-medium text-text-hero">
              {String(summary.completedGoals).padStart(2, '0')}
            </span>
            <span className="text-text-muted">
              {' '}
              / {String(summary.activeGoals).padStart(2, '0')} metas
            </span>
          </span>

          {hasFinancialGoals && (
            <>
              <span aria-hidden="true" className="hidden h-3.5 w-px bg-border sm:inline-block" />
              <span className="inline-flex items-baseline gap-1.5 text-xs">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-text-muted">
                  Reservado
                </span>
                <Money
                  cents={summary.totalCurrentCents}
                  className="font-medium text-text-hero"
                />
              </span>
            </>
          )}

          <span aria-hidden="true" className="hidden h-3.5 w-px bg-border sm:inline-block" />

          <div className="inline-flex items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-text-muted">
              Avanço
            </span>
            <div className="w-16 shrink-0">
              <ProgressBar
                percent={summary.overallProgressPercent}
                label="Avanço do ano"
              />
            </div>
            <span className="font-mono text-xs font-medium text-text-hero tabular-nums">
              {formatPercentPTBR(summary.overallProgressPercent)}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleExpanded}
          aria-expanded={expanded}
          aria-controls="sintese-detalhes"
          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[6px] border border-transparent px-2 font-mono text-[10px] uppercase tracking-[0.12em] text-text-muted transition-colors hover:border-border hover:bg-surface-elevated/80 hover:text-text-hero"
        >
          <span>{expanded ? 'Recolher' : 'Detalhes'}</span>
          <motion.span
            aria-hidden="true"
            animate={{ rotate: expanded ? 180 : 0 }}
            transition={{ duration: 0.22, ease: EASE }}
            className="inline-flex"
          >
            <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.75} />
          </motion.span>
        </button>
      </div>

      {/* Expandable detailed breakdown */}
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            id="sintese-detalhes"
            key="synthesis-details"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: EASE }}
            className="overflow-hidden"
          >
            <div className="flex items-center justify-between border-t border-border bg-bg/35 px-5 py-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-text-muted">
                Resumo consolidado
              </span>
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-text-muted tabular-nums">
                Ref. {formatMonthYear(referenceMonth)}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-px border-t border-border bg-border sm:grid-cols-3">
              <Figure
                label="Reservado"
                value={<Money cents={summary.totalCurrentCents} />}
                hint={
                  <span className="tabular-nums">
                    {String(summary.completedGoals).padStart(2, '0')} /{' '}
                    {String(summary.activeGoals).padStart(2, '0')} metas concluídas
                    {nonFinancialHint}
                  </span>
                }
              />
              <Figure
                label="Meta total"
                value={<Money cents={summary.totalTargetCents} />}
                hint={
                  <>
                    Faltam <Money cents={summary.totalRemainingCents} />
                    {summary.nonFinancialGoals > 0 ? ' (metas em R$)' : ''}
                  </>
                }
              />
              <Figure
                label={`Ritmo necessário até dez/${refYear}`}
                value={
                  <>
                    <Money cents={requiredUntilDecCents} />
                    <span className="ml-1 text-sm text-text-muted">/mês</span>
                  </>
                }
                hint={
                  <>
                    Pelos prazos individuais:{' '}
                    <Money cents={summary.totalRequiredMonthlyCents} />/mês
                  </>
                }
              />
            </div>

            <div className="border-t border-border px-5 pb-5 pt-4">
              <div className="mb-2.5 flex items-baseline justify-between font-mono text-[11px] tabular-nums text-text-muted">
                <span className="uppercase tracking-[0.12em]">Avanço do ano</span>
                <span className="text-sm text-text-hero">
                  {formatPercentPTBR(summary.overallProgressPercent)}
                </span>
              </div>
              <ProgressBar
                percent={summary.overallProgressPercent}
                ticks
                label="Avanço detalhado do ano"
              />
              <div className="relative mt-2 h-4 font-mono text-[10px] tabular-nums">
                {summary.milestones.map((milestone) => (
                  <span
                    key={milestone.percent}
                    className={`absolute ${milestone.percent === 100 ? 'right-0' : '-translate-x-1/2'} ${
                      milestone.reached ? 'text-milestone' : 'text-text-muted'
                    }`}
                    style={
                      milestone.percent === 100
                        ? undefined
                        : { left: `${milestone.percent}%` }
                    }
                  >
                    {milestone.percent}%
                  </span>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function Figure({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint: ReactNode;
}) {
  return (
    <div className="bg-surface/90 px-5 py-5">
      <div className={monoLabel}>{label}</div>
      <div className="mt-2.5 font-mono text-2xl font-medium tracking-tight text-text-hero tabular-nums">
        {value}
      </div>
      <div className="mt-1.5 text-xs text-text-muted">{hint}</div>
    </div>
  );
}
