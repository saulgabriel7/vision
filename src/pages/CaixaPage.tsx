/**
 * Vision — Caixa Page (Fluxo de Caixa & Distribuição)
 * Author: saulgabriel
 */

import { useMemo, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { CashSummary } from '../components/caixa/CashSummary';
import { DistributeModal } from '../components/caixa/DistributeModal';
import { MonthSelector } from '../components/caixa/MonthSelector';
import { TransactionForm } from '../components/caixa/TransactionForm';
import { TransactionList } from '../components/caixa/TransactionList';
import { useData } from '../components/DataContext';
import { PageHeader, PageTransition } from '../components/ui';
import type { YearMonth } from '../types';
import { calculateMonthlyCashflow2027, getDefaultCashflowMonth } from '../utils';

export function CaixaPage() {
  const { transactions, goals } = useData();
  const [month, setMonth] = useState<YearMonth>(() => getDefaultCashflowMonth());
  const [distributing, setDistributing] = useState(false);

  const cashflow = useMemo(() => calculateMonthlyCashflow2027(transactions), [transactions]);
  const selected = cashflow.find((m) => m.month === month) ?? cashflow[0]!;
  const monthLabel = `${selected.fullLabel} 2027`;

  const monthTransactions = useMemo(
    () =>
      transactions
        .filter((t) => t.month === month)
        .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)),
    [transactions, month],
  );

  const activeGoals = useMemo(() => goals.filter((g) => !g.archived), [goals]);
  const eligibleCount = activeGoals.filter((g) => g.currentCents < g.targetCents).length;
  const available = selected.freeCashCents;
  const canDistribute = available > 0 && eligibleCount > 0;
  const distributeHint =
    available <= 0
      ? 'Sem sobra disponível neste mês'
      : eligibleCount === 0
        ? 'Nenhuma meta a completar'
        : `${String(eligibleCount).padStart(2, '0')} ${eligibleCount === 1 ? 'meta elegível' : 'metas elegíveis'}`;

  return (
    <PageTransition>
      <PageHeader
        indexLabel="02 / 04"
        sectionCode="CAIXA"
        title="Fluxo de Caixa 2027"
        subtitle="Entradas, saídas e aportes de cada mês. O que sobra pode ser distribuído entre as metas em um único passo."
      />

      <MonthSelector months={cashflow} value={month} onChange={setMonth} />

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
        <div className="order-1 lg:sticky lg:top-20 lg:order-2">
          <TransactionForm month={month} goals={activeGoals} />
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
    </PageTransition>
  );
}
