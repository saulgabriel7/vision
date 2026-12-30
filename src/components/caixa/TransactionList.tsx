/**
 * Vision — Caixa: monthly revenue & contributions list with inline removal
 * Author: saulgabriel
 */

import { useMemo, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { Trash2 } from 'lucide-react';
import type { FinancialTransaction, VisionGoal } from '../../types';
import { formatShortDate, toFriendlyError } from '../../utils';
import { useData } from '../DataContext';
import { useToast } from '../Toast';
import { InlineConfirm, Money, SectionLabel } from '../ui';

interface TransactionListProps {
  items: readonly FinancialTransaction[];
  goals: readonly VisionGoal[];
  monthLabel: string;
}

export function TransactionList({ items, goals, monthLabel }: TransactionListProps) {
  const { deleteTransaction } = useData();
  const { notify } = useToast();
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const visibleItems = useMemo(
    () => items.filter((item) => item.type === 'entrada' || item.type === 'aporte_meta'),
    [items],
  );
  const goalTitles = useMemo(() => new Map(goals.map((g) => [g.id, g.title])), [goals]);

  const handleDelete = async (item: FinancialTransaction) => {
    setBusy(true);
    try {
      await deleteTransaction(item.id);
      setPendingDelete(null);
      notify(
        item.type === 'aporte_meta'
          ? 'Aporte removido e meta ajustada.'
          : 'Faturamento removido.',
      );
    } catch (err) {
      notify(toFriendlyError(err, 'Não foi possível remover o registro.'), 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label={`Registros de ${monthLabel}`}
      className="rounded-[8px] border border-border bg-surface"
    >
      <div className="border-b border-border px-5 py-3.5">
        <SectionLabel
          aside={
            <span className="font-mono text-[11px] text-text-muted tabular-nums">
              {String(visibleItems.length).padStart(2, '0')}{' '}
              {visibleItems.length === 1 ? 'registro' : 'registros'}
            </span>
          }
        >
          Entradas · {monthLabel}
        </SectionLabel>
      </div>

      {visibleItems.length === 0 ? (
        <div className="px-5 py-12 text-center">
          <p className="font-serif text-2xl text-text-hero">
            Nenhum faturamento registrado em {monthLabel}.
          </p>
          <p className="mx-auto mt-2 max-w-sm text-sm text-text-muted">
            Informe o valor faturado no formulário ao lado para acompanhar a evolução do seu ano.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {visibleItems.map((item) => {
            const isEntrada = item.type === 'entrada';
            const goalTitle = item.goalId ? (goalTitles.get(item.goalId) ?? 'Meta removida') : null;
            return (
              <li key={item.id} className="px-5 py-3.5">
                <div className="grid grid-cols-[44px_minmax(0,1fr)_auto] items-start gap-3">
                  <span className="pt-0.5 font-mono text-xs text-text-muted tabular-nums">
                    {formatShortDate(item.date)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm text-text-hero">{item.description}</p>
                    <p className="mt-0.5 truncate font-mono text-[10px] uppercase tracking-[0.1em] text-text-muted">
                      {isEntrada ? 'FATURAMENTO' : 'APORTE'}
                      {goalTitle ? ` · ${goalTitle}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Money
                      cents={item.amountCents}
                      sign={isEntrada ? 'plus' : undefined}
                      className={`text-sm ${isEntrada ? 'text-accent' : 'text-text-hero'}`}
                    />
                    <button
                      type="button"
                      onClick={() => setPendingDelete(pendingDelete === item.id ? null : item.id)}
                      aria-label={`Remover ${item.description}`}
                      aria-expanded={pendingDelete === item.id}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-text-muted transition-colors hover:bg-bg-subtle hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
                <AnimatePresence initial={false}>
                  {pendingDelete === item.id && (
                    <div className="mt-3">
                      <InlineConfirm
                        message={
                          item.type === 'aporte_meta'
                            ? 'Remover este aporte? O acumulado da meta será reduzido.'
                            : 'Remover este registro de faturamento?'
                        }
                        confirmLabel="Remover"
                        onConfirm={() => handleDelete(item)}
                        onCancel={() => setPendingDelete(null)}
                        busy={busy}
                      />
                    </div>
                  )}
                </AnimatePresence>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
