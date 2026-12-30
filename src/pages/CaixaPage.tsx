/**
 * Vision — Caixa Page (Faturamento Anual e Mensal)
 * Author: saulgabriel
 */

import { useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp } from '../components/AppContext';
import { CashSummary } from '../components/caixa/CashSummary';
import { MonthSelector } from '../components/caixa/MonthSelector';
import { TransactionForm } from '../components/caixa/TransactionForm';
import { TransactionList } from '../components/caixa/TransactionList';
import { useData } from '../components/DataContext';
import { PageHeader, PageTransition, iconButton } from '../components/ui';
import {
  calculateAnnualRevenueSummary,
  calculateMonthlyCashflow2027,
  formatYearMonth,
  isMonetaryGoal,
  parseYearMonth,
} from '../utils';

export function CaixaPage() {
  const { selectedCaixaMonth: month, setSelectedCaixaMonth: setMonth } = useApp();
  const { transactions, goals, error } = useData();

  const { year: selectedYear, month: selectedMonthNum } = parseYearMonth(month);
  const cashflow = useMemo(
    () => calculateMonthlyCashflow2027(transactions, selectedYear),
    [transactions, selectedYear],
  );
  const revenue = useMemo(
    () => calculateAnnualRevenueSummary(transactions, selectedYear),
    [transactions, selectedYear],
  );
  const selectedMonthRevenue =
    revenue.months.find((m) => m.month === month) ?? revenue.months[0]!;
  const monthLabel = `${selectedMonthRevenue.fullLabel} ${selectedYear}`;

  const monthTransactions = useMemo(
    () =>
      transactions
        .filter(
          (t) =>
            t.month === month &&
            (t.type === 'entrada' || t.type === 'aporte_meta'),
        )
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [transactions, month],
  );

  const monetaryGoals = useMemo(
    () => goals.filter((g) => !g.archived && isMonetaryGoal(g)),
    [goals],
  );

  return (
    <PageTransition>
      <PageHeader
        indexLabel="02 / 04"
        sectionCode="CAIXA"
        title={`Faturamento ${selectedYear}`}
        subtitle="Registre quanto você faturou ao longo do ano e acompanhe a evolução mês a mês."
        actions={
          <div className="flex items-center gap-1.5" role="group" aria-label="Selecionar ano">
            <button
              type="button"
              onClick={() => setMonth(formatYearMonth(selectedYear - 1, selectedMonthNum))}
              aria-label={`Ver ano ${selectedYear - 1}`}
              className={iconButton}
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
            </button>
            <span className="flex h-9 min-w-[64px] items-center justify-center rounded-[6px] border border-border bg-surface-elevated px-2.5 font-mono text-xs font-medium text-text-hero tabular-nums">
              {selectedYear}
            </span>
            <button
              type="button"
              onClick={() => setMonth(formatYearMonth(selectedYear + 1, selectedMonthNum))}
              aria-label={`Ver ano ${selectedYear + 1}`}
              className={iconButton}
            >
              <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        }
      />

      {error && (
        <p className="rounded-[6px] border border-danger/30 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      <MonthSelector months={cashflow} value={month} onChange={setMonth} />

      <CashSummary revenue={revenue} selectedMonth={selectedMonthRevenue} />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="order-2 lg:order-1">
          <TransactionList items={monthTransactions} goals={goals} monthLabel={monthLabel} />
        </div>
        <div className="order-1 lg:sticky lg:top-[calc(4rem+env(safe-area-inset-top)+1.5rem)] lg:order-2">
          <TransactionForm month={month} goals={monetaryGoals} />
        </div>
      </div>
    </PageTransition>
  );
}
