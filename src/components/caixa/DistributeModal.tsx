/**
 * Vision — Caixa: distribute monthly surplus across goals in one step
 * Author: saulgabriel
 */

import { useId, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { YearMonth } from '../../types';
import {
  allocateByWeights,
  calculateGoalMetrics,
  formatMonthLong,
  formatMonthYear,
  isMonetaryGoal,
  toFriendlyError,
} from '../../utils';
import { useData } from '../DataContext';
import { useToast } from '../Toast';
import { ModalShell, Money, MoneyInput, buttonClass, iconButton, monoLabel } from '../ui';

interface DistributeModalProps {
  month: YearMonth;
  availableCents: number;
  onClose: () => void;
}

export function DistributeModal({ month, availableCents, onClose }: DistributeModalProps) {
  const { goals, distributeSurplus, referenceMonth } = useData();
  const { notify } = useToast();
  const titleId = useId();

  const eligible = useMemo(
    () =>
      goals
        .filter((g) => !g.archived && isMonetaryGoal(g) && g.currentCents < g.targetCents)
        .map((goal) => ({
          goal,
          remaining: goal.targetCents - goal.currentCents,
          required: calculateGoalMetrics(goal, referenceMonth).requiredMonthlyCents,
        })),
    [goals, referenceMonth],
  );

  const buildAllocation = (strategy: 'ritmo' | 'igual'): Record<string, number> => {
    const values = allocateByWeights(
      availableCents,
      eligible.map((item) => ({
        weight: strategy === 'ritmo' ? item.required || item.remaining : 1,
        cap: item.remaining,
      })),
    );
    return Object.fromEntries(eligible.map((item, i) => [item.goal.id, values[i] ?? 0]));
  };

  const [allocation, setAllocation] = useState<Record<string, number>>(() => buildAllocation('ritmo'));
  const [busy, setBusy] = useState(false);

  const total = eligible.reduce((sum, item) => sum + (allocation[item.goal.id] ?? 0), 0);
  const leftover = availableCents - total;
  const over = leftover < 0;
  const count = eligible.filter((item) => (allocation[item.goal.id] ?? 0) > 0).length;

  const handleConfirm = async () => {
    if (over || total <= 0) return;
    setBusy(true);
    try {
      await distributeSurplus(
        month,
        eligible.map((item) => ({ goalId: item.goal.id, amountCents: allocation[item.goal.id] ?? 0 })),
      );
      notify(`Sobra distribuída em ${count} ${count === 1 ? 'meta' : 'metas'}.`);
      onClose();
    } catch (err) {
      notify(toFriendlyError(err, 'Não foi possível distribuir.'), 'danger');
      setBusy(false);
    }
  };

  return (
    <ModalShell labelledBy={titleId} onRequestClose={onClose} size="lg">
      <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4 sm:px-6">
        <div className="space-y-1">
          <div className={`${monoLabel} tabular-nums`}>+ {formatMonthLong(month)}</div>
          <h2 id={titleId} className="font-serif text-3xl leading-tight text-text-hero">
            Distribuir sobra nas metas
          </h2>
          <p className="text-sm text-text-muted">
            Disponível: <Money cents={availableCents} className="text-text-hero" />
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Fechar" className={iconButton}>
          <X className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-border px-5 py-3 sm:px-6">
        <span className={`${monoLabel} mr-1`}>Sugestão</span>
        <button type="button" onClick={() => setAllocation(buildAllocation('ritmo'))} className={buttonClass('secondary', 'sm')}>
          Proporcional ao ritmo
        </button>
        <button type="button" onClick={() => setAllocation(buildAllocation('igual'))} className={buttonClass('secondary', 'sm')}>
          Igualmente
        </button>
        <button type="button" onClick={() => setAllocation({})} className={buttonClass('ghost', 'sm')}>
          Limpar
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {eligible.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-text-muted">
            Nenhuma meta ativa com saldo a completar.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {eligible.map((item) => {
              const value = allocation[item.goal.id] ?? 0;
              const inputId = `dist-${item.goal.id}`;
              return (
                <li
                  key={item.goal.id}
                  className="grid gap-3 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_200px] sm:items-center sm:px-6"
                >
                  <div className="min-w-0">
                    <label htmlFor={inputId} className="block truncate font-serif text-xl leading-tight text-text-hero">
                      {item.goal.title}
                    </label>
                    <p className="mt-1 font-mono text-[11px] text-text-muted tabular-nums">
                      Faltam <Money cents={item.remaining} /> · ritmo <Money cents={item.required} />/mês ·
                      prazo {formatMonthYear(item.goal.targetDate)}
                    </p>
                    {value > item.remaining && (
                      <p className="mt-1 text-xs text-milestone">Valor acima do que falta para concluir.</p>
                    )}
                  </div>
                  <MoneyInput
                    id={inputId}
                    value={value}
                    onChange={(cents) => setAllocation((prev) => ({ ...prev, [item.goal.id]: cents }))}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-3 border-t border-border px-5 py-4 pb-safe sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="font-mono text-xs tabular-nums">
          <div className="text-text-hero">
            Alocado <Money cents={total} /> de <Money cents={availableCents} />
          </div>
          <div className={over ? 'text-danger' : 'text-text-muted'}>
            {over ? (
              <>
                Excede a sobra em <Money cents={-leftover} />
              </>
            ) : (
              <>
                Permanece livre <Money cents={leftover} />
              </>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className={buttonClass('secondary')}>
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={busy || over || total <= 0}
            className={buttonClass('primary')}
          >
            Confirmar {count > 0 ? `${count} ${count === 1 ? 'aporte' : 'aportes'}` : 'distribuição'}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
