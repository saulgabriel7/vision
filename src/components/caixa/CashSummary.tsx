/**
 * Vision — Caixa: annual & monthly revenue summary
 * Author: saulgabriel
 */

import type { AnnualRevenueSummary, MonthlyRevenueSummary } from '../../types';
import { formatPercentPTBR } from '../../utils';
import { Money, monoLabel } from '../ui';

interface CashSummaryProps {
  revenue: AnnualRevenueSummary;
  selectedMonth: MonthlyRevenueSummary;
}

export function CashSummary({ revenue, selectedMonth }: CashSummaryProps) {
  const { year, totalIncomeCents, totalEntryCount, monthsWithIncome, averageMonthlyCents } =
    revenue;

  return (
    <section
      aria-label={`Resumo de faturamento de ${year}`}
      className="overflow-hidden rounded-[8px] border border-border bg-surface"
    >
      {/* Foreground hero: Total faturado em {selectedYear} */}
      <div className="px-5 py-5 sm:px-6 sm:py-6">
        <div className={`${monoLabel} flex items-center gap-2`}>
          <span aria-hidden="true" className="text-accent">
            +
          </span>
          Total faturado em {year}
        </div>
        <div className="mt-2 text-3xl tracking-tight text-text-hero sm:text-4xl">
          <Money cents={totalIncomeCents} />
        </div>
        <p className="mt-1.5 text-xs text-text-muted tabular-nums">
          {monthsWithIncome > 0
            ? `Acumulado em ${monthsWithIncome} ${monthsWithIncome === 1 ? 'mês com faturamento' : 'meses com faturamento'} ao longo de ${year}`
            : `Nenhum faturamento registrado em ${year} ainda`}
        </p>
      </div>

      {/* Supporting metrics: Selected month, Monthly average, Annual entry count */}
      <div className="grid grid-cols-1 gap-px border-t border-border bg-border sm:grid-cols-3">
        <div className="bg-surface px-5 py-4">
          <div className={monoLabel}>Faturado em {selectedMonth.fullLabel}</div>
          <div className="mt-2 text-lg text-text-hero sm:text-xl">
            <Money
              cents={selectedMonth.incomeCents}
              sign={selectedMonth.incomeCents > 0 ? 'plus' : undefined}
            />
          </div>
          <p className="mt-1 font-mono text-[11px] text-text-muted tabular-nums">
            {selectedMonth.entryCount > 0
              ? `${selectedMonth.entryCount} ${selectedMonth.entryCount === 1 ? 'entrada' : 'entradas'} · ${formatPercentPTBR(selectedMonth.shareOfYearPercent)} do ano`
              : 'Sem entradas neste mês'}
          </p>
        </div>

        <div className="bg-surface px-5 py-4">
          <div className={monoLabel}>Média mensal</div>
          <div className="mt-2 text-lg text-text-hero sm:text-xl">
            <Money cents={averageMonthlyCents} />
          </div>
          <p className="mt-1 font-mono text-[11px] text-text-muted tabular-nums">
            {monthsWithIncome > 0
              ? `Nos ${monthsWithIncome} ${monthsWithIncome === 1 ? 'mês movimentado' : 'meses movimentados'}`
              : 'Dos meses com faturamento'}
          </p>
        </div>

        <div className="bg-surface px-5 py-4">
          <div className={monoLabel}>Entradas no ano</div>
          <div className="mt-2 font-mono text-lg text-text-hero sm:text-xl tabular-nums">
            {String(totalEntryCount).padStart(2, '0')}
          </div>
          <p className="mt-1 font-mono text-[11px] text-text-muted tabular-nums">
            {totalEntryCount === 1 ? 'registro de faturamento' : 'registros de faturamento'}
          </p>
        </div>
      </div>
    </section>
  );
}
