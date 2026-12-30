/**
 * Vision — Caixa Page (Fluxo de Caixa, Distribuição & Check-in Mensal)
 * Author: saulgabriel
 */

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { CashSummary } from '../components/caixa/CashSummary';
import { DistributeModal } from '../components/caixa/DistributeModal';
import { MonthlyCheckinModal } from '../components/caixa/MonthlyCheckinModal';
import {
  readMonthlyCheckin,
  type MonthlyCheckinRecord,
} from '../components/caixa/monthlyCheckinStorage';
import { MonthSelector } from '../components/caixa/MonthSelector';
import { TransactionForm } from '../components/caixa/TransactionForm';
import { TransactionList } from '../components/caixa/TransactionList';
import { useData } from '../components/DataContext';
import { PageHeader, PageTransition, buttonClass, iconButton, monoLabel } from '../components/ui';
import type { YearMonth } from '../types';
import {
  calculateMonthlyCashflow2027,
  formatShortDate,
  formatYearMonth,
  getDefaultCashflowMonth,
  isMonetaryGoal,
  parseYearMonth,
} from '../utils';

export function CaixaPage() {
  const { transactions, goals } = useData();
  const [month, setMonth] = useState<YearMonth>(() => getDefaultCashflowMonth());
  const [distributing, setDistributing] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkin, setCheckin] = useState<MonthlyCheckinRecord | null>(() =>
    readMonthlyCheckin(getDefaultCashflowMonth()),
  );

  useEffect(() => {
    setCheckin(readMonthlyCheckin(month));
  }, [month]);

  const { year: selectedYear, month: selectedMonthNum } = parseYearMonth(month);
  const cashflow = useMemo(
    () => calculateMonthlyCashflow2027(transactions, selectedYear),
    [transactions, selectedYear],
  );
  const selected = cashflow.find((m) => m.month === month) ?? cashflow[0]!;
  const monthLabel = `${selected.fullLabel} ${selectedYear}`;

  const monthTransactions = useMemo(
    () =>
      transactions
        .filter((t) => t.month === month)
        .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)),
    [transactions, month],
  );

  const monetaryGoals = useMemo(
    () => goals.filter((g) => !g.archived && isMonetaryGoal(g)),
    [goals],
  );
  const eligibleCount = monetaryGoals.filter((g) => g.currentCents < g.targetCents).length;
  const available = selected.freeCashCents;
  const canDistribute = available > 0 && eligibleCount > 0;
  const distributeHint =
    available <= 0
      ? 'Sem sobra disponível neste mês'
      : eligibleCount === 0
        ? 'Nenhuma meta a completar'
        : `${String(eligibleCount).padStart(2, '0')} ${eligibleCount === 1 ? 'meta em aberto' : 'metas em aberto'}`;

  return (
    <PageTransition>
      <PageHeader
        indexLabel="02 / 04"
        sectionCode="CAIXA"
        title={`Fluxo de Caixa ${selectedYear}`}
        subtitle="Entradas, saídas e aportes do mês. Direcione a sobra para as metas que envolvem investimento."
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

      <MonthSelector months={cashflow} value={month} onChange={setMonth} />

      {/* Compact monthly check-in ritual strip */}
      {checkin ? (
        <aside
          aria-label={`Check-in de ${selected.fullLabel} concluído`}
          className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-border bg-surface/85 px-5 py-3 backdrop-blur-md"
        >
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className={`${monoLabel} shrink-0 text-milestone tabular-nums`}>
              + Check-in de {selected.fullLabel} concluído em{' '}
              {formatShortDate(checkin.completedAt.slice(0, 10))}
            </span>
            {checkin.note && (
              <span className="line-clamp-1 font-serif text-base italic text-text-muted">
                &ldquo;{checkin.note}&rdquo;
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCheckingIn(true)}
            className={buttonClass('ghost', 'sm')}
          >
            Revisar
          </button>
        </aside>
      ) : (
        <aside
          aria-label={`Ritual do mês de ${monthLabel}`}
          className="flex flex-col gap-3 rounded-[8px] border border-border bg-surface/85 px-5 py-3.5 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0 space-y-0.5">
            <div className={`${monoLabel} flex items-center gap-1.5 tabular-nums`}>
              <span aria-hidden="true" className="text-accent">+</span>
              Ritual do mês · {monthLabel}
            </div>
            <p className="text-sm text-text-muted">
              Feche o mês em 3 passos — revise a sobra, direcione aportes e registre seu ritmo.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCheckingIn(true)}
            className={`${buttonClass('secondary', 'sm')} shrink-0 self-start sm:self-auto`}
          >
            Iniciar check-in
          </button>
        </aside>
      )}

      <CashSummary
        month={selected}
        canDistribute={canDistribute}
        distributeHint={distributeHint}
        onDistribute={() => setDistributing(true)}
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="order-2 lg:order-1">
          <TransactionList items={monthTransactions} goals={goals} monthLabel={monthLabel} />
        </div>
        <div className="order-1 lg:sticky lg:top-[calc(4rem+env(safe-area-inset-top)+1.5rem)] lg:order-2">
          <TransactionForm month={month} goals={monetaryGoals} />
        </div>
      </div>

      <AnimatePresence>
        {distributing && (
          <DistributeModal
            key={month}
            month={month}
            availableCents={available}
            onClose={() => setDistributing(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {checkingIn && (
          <MonthlyCheckinModal
            key={`checkin-${month}`}
            month={month}
            cashflowMonth={selected}
            existingCheckin={checkin}
            onClose={() => setCheckingIn(false)}
            onComplete={(record) => setCheckin(record)}
          />
        )}
      </AnimatePresence>
    </PageTransition>
  );
}
