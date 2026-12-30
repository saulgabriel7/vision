/**
 * Vision — Caixa: monthly summary
 * Author: saulgabriel
 */

import type { MonthlyCashflow2027 } from '../../types';
import { parseYearMonth } from '../../utils';
import { Money, buttonClass, monoLabel } from '../ui';

interface CashSummaryProps {
  month: MonthlyCashflow2027;
  canDistribute: boolean;
  distributeHint: string;
  onDistribute: () => void;
}

export function CashSummary({ month, canDistribute, distributeHint, onDistribute }: CashSummaryProps) {
  const { year } = parseYearMonth(month.month);
  const figures = [
    { label: 'Entradas', cents: month.incomeCents, sign: 'plus' as const },
    { label: 'Saídas fixas', cents: month.fixedExpenseCents, sign: 'minus' as const },
    { label: 'Saídas variáveis', cents: month.variableExpenseCents, sign: 'minus' as const },
    { label: 'Aportes', cents: month.contributionCents, sign: 'minus' as const },
  ];
  const negative = month.freeCashCents < 0;

  return (
    <section
      aria-label={`Resumo de ${month.fullLabel} de ${year}`}
      className="overflow-hidden rounded-[8px] border border-border bg-surface"
    >
      <div className="grid grid-cols-2 gap-px bg-border md:grid-cols-4">
        {figures.map((figure) => (
          <div key={figure.label} className="bg-surface px-5 py-4">
            <div className={monoLabel}>{figure.label}</div>
            <div className="mt-2 text-lg text-text-hero sm:text-xl">
              <Money cents={figure.cents} sign={figure.cents > 0 ? figure.sign : undefined} />
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-5 border-t border-border px-5 py-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className={`${monoLabel} flex items-center gap-2`}>
            <span aria-hidden="true" className="text-accent">+</span>
            Sobra disponível do mês
          </div>
          <div
            className={`mt-2 text-3xl tracking-tight sm:text-4xl ${negative ? 'text-danger' : 'text-text-hero'}`}
          >
            <Money cents={month.freeCashCents} />
          </div>
          <p className="mt-1.5 text-xs text-text-muted">
            Entradas menos saídas e aportes · acumulado no ano{' '}
            <Money cents={month.cumulativeBalanceCents} />
          </p>
        </div>
        <div className="flex flex-col items-start gap-1.5 sm:items-end">
          <button
            type="button"
            onClick={onDistribute}
            disabled={!canDistribute}
            className={buttonClass('primary')}
          >
            Distribuir sobra nas metas
          </button>
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-text-muted">
            {distributeHint}
          </span>
        </div>
      </div>
    </section>
  );
}
