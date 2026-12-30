/**
 * Vision — Board: contribution modal
 * Author: saulgabriel
 */

import { useId, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { VisionGoal } from '../../types';
import {
  calculateGoalMetrics,
  defaultDateForMonth,
  formatMonthLong,
  formatMonthYear,
  formatPercentPTBR,
  isISODate,
  safeMonthOfDate,
} from '../../utils';
import { useData } from '../DataContext';
import { useToast } from '../Toast';
import {
  DatePicker,
  Field,
  ModalShell,
  Money,
  MoneyInput,
  ProgressBar,
  buttonClass,
  iconButton,
  inputClass,
  monoLabel,
} from '../ui';

interface AporteModalProps {
  goal: VisionGoal;
  onClose: () => void;
  onGoalCompleted?: (goal: VisionGoal) => void;
}

export function AporteModal({ goal, onClose, onGoalCompleted }: AporteModalProps) {
  const { addTransactions, referenceMonth } = useData();
  const { notify } = useToast();
  const titleId = useId();
  const amountId = useId();
  const dateId = useId();
  const noteId = useId();

  const metrics = calculateGoalMetrics(goal, referenceMonth);
  const [amount, setAmount] = useState<number>(metrics.requiredMonthlyCents);
  const [date, setDate] = useState(() => defaultDateForMonth(referenceMonth));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const after = goal.currentCents + amount;
  const afterPercent = goal.targetCents > 0 ? Math.min(100, (after / goal.targetCents) * 100) : 0;
  const crossed = metrics.milestones.filter((m) => !m.reached && amount > 0 && after >= m.thresholdCents);
  const month = safeMonthOfDate(date);

  const amountError = amount <= 0 ? 'Informe um valor maior que zero.' : null;
  const dateError = !isISODate(date) ? 'Informe uma data válida.' : null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (amountError || dateError) {
      setShowErrors(true);
      return;
    }
    setBusy(true);
    try {
      await addTransactions([
        {
          type: 'aporte_meta',
          amountCents: amount,
          date,
          description: note.trim() || `Aporte · ${goal.title}`,
          category: 'aporte',
          goalId: goal.id,
          recurring: false,
        },
      ]);
      const completedNow = goal.currentCents < goal.targetCents && after >= goal.targetCents;
      notify(
        crossed.length > 0
          ? `Aporte registrado. Marco de ${crossed[crossed.length - 1]?.percent}% alcançado.`
          : 'Aporte registrado.',
      );
      if (completedNow) {
        onGoalCompleted?.({ ...goal, currentCents: after });
      }
      onClose();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Não foi possível registrar o aporte.', 'danger');
      setBusy(false);
    }
  };

  return (
    <ModalShell labelledBy={titleId} onRequestClose={onClose}>
      <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
        <div className="min-w-0 space-y-1">
          <div className={`${monoLabel} tabular-nums`}>
            + Aporte · prazo {formatMonthYear(goal.targetDate)}
          </div>
          <h2 id={titleId} className="truncate font-serif text-2xl leading-tight text-text-hero">
            {goal.title}
          </h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Fechar" className={iconButton}>
          <X className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
        <div className="space-y-5 overflow-y-auto px-5 py-5">
          <Field
            label="Valor do aporte"
            htmlFor={amountId}
            error={showErrors ? amountError : null}
            hint={
              metrics.requiredMonthlyCents > 0 ? (
                <>
                  Ritmo necessário: <Money cents={metrics.requiredMonthlyCents} />/mês
                </>
              ) : undefined
            }
          >
            <MoneyInput
              id={amountId}
              value={amount}
              onChange={setAmount}
              invalid={showErrors && Boolean(amountError)}
              autoFocus
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Data" htmlFor={dateId} error={showErrors ? dateError : null}>
              <DatePicker
                id={dateId}
                value={date}
                onChange={setDate}
                invalid={showErrors && Boolean(dateError)}
              />
            </Field>
            <Field label="Observação (opcional)" htmlFor={noteId}>
              <input
                id={noteId}
                type="text"
                value={note}
                maxLength={80}
                onChange={(event) => setNote(event.target.value)}
                placeholder={`Aporte · ${goal.title}`}
                className={inputClass}
              />
            </Field>
          </div>

          <div className="space-y-2.5 rounded-[6px] border border-border bg-bg px-4 py-3.5">
            <div className="flex items-baseline justify-between font-mono text-[11px] uppercase tracking-[0.12em] text-text-muted">
              <span>Após o aporte</span>
              <span className="text-sm text-text-hero tabular-nums">
                {formatPercentPTBR(afterPercent)}
              </span>
            </div>
            <ProgressBar percent={afterPercent} label="Progresso após o aporte" />
            <div className="text-sm">
              <Money cents={after} className="text-text-hero" />
              <span className="font-mono text-text-muted"> / </span>
              <Money cents={goal.targetCents} className="text-text-muted" />
            </div>
            {crossed.length > 0 && (
              <p className="text-xs text-milestone">
                Este aporte alcança o marco de {crossed.map((m) => `${m.percent}%`).join(', ')}.
              </p>
            )}
          </div>

          {month && (
            <p className="text-xs text-text-muted">
              O aporte também entra no Caixa de {formatMonthLong(month)}, reduzindo a sobra do mês.
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-border px-5 py-3.5 pb-safe">
          <button type="button" onClick={onClose} className={buttonClass('secondary')}>
            Cancelar
          </button>
          <button type="submit" disabled={busy} className={buttonClass('primary')}>
            Registrar aporte
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
