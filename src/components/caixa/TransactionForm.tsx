/**
 * Vision — Caixa: ultra-fast revenue entry form (+ discreet goal contribution toggle)
 * Author: saulgabriel
 */

import { useEffect, useId, useState, type FormEvent } from 'react';
import type { VisionGoal, YearMonth } from '../../types';
import {
  MONTHS_PT_BR,
  daysInMonth,
  defaultDateForMonth,
  formatMonthShort,
  isISODate,
  monthOfDate,
  parseYearMonth,
  toFriendlyError,
} from '../../utils';
import { useData, type TransactionInput } from '../DataContext';
import { useToast } from '../Toast';
import {
  DatePicker,
  Field,
  MoneyInput,
  SectionLabel,
  SelectBox,
  buttonClass,
  inputClass,
} from '../ui';

type EntryMode = 'entrada' | 'aporte_meta';

interface FormDraft {
  mode: EntryMode;
  description: string;
  amountCents: number;
  date: string;
  goalId: string;
}

function emptyDraft(month: YearMonth, mode: EntryMode = 'entrada'): FormDraft {
  return {
    mode,
    description: '',
    amountCents: 0,
    date: defaultDateForMonth(month),
    goalId: '',
  };
}

interface TransactionFormProps {
  month: YearMonth;
  goals: readonly VisionGoal[];
}

export function TransactionForm({ month, goals }: TransactionFormProps) {
  const { addTransactions } = useData();
  const { notify } = useToast();
  const ids = {
    desc: useId(),
    amount: useId(),
    date: useId(),
    goal: useId(),
  };
  const [draft, setDraft] = useState<FormDraft>(() => emptyDraft(month));
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);

  // Keep the draft date aligned with the selected month
  useEffect(() => {
    setDraft((prev) =>
      monthOfDate(prev.date) === month ? prev : { ...prev, date: defaultDateForMonth(month) },
    );
  }, [month]);

  const update = <K extends keyof FormDraft>(key: K, value: FormDraft[K]) =>
    setDraft((prev) => ({ ...prev, [key]: value }));

  const isAporte = draft.mode === 'aporte_meta';
  const entryMonth = isISODate(draft.date) ? monthOfDate(draft.date) : month;
  const monthFullLabel =
    MONTHS_PT_BR[parseYearMonth(entryMonth).month - 1]?.full ?? entryMonth;
  const defaultRevenueDescription = `Faturamento · ${monthFullLabel}`;

  const pristine =
    draft.description === '' && draft.amountCents === 0 && draft.goalId === '';

  const errors = {
    amount: draft.amountCents > 0 ? null : 'Informe um valor maior que zero.',
    goal: !isAporte || draft.goalId ? null : 'Escolha a meta que recebe o aporte.',
    date: !isISODate(draft.date) ? 'Informe uma data válida.' : null,
  };
  const hasErrors = Object.values(errors).some(Boolean);

  const toggleAporteMode = () => {
    setDraft((prev) => ({
      ...prev,
      mode: prev.mode === 'aporte_meta' ? 'entrada' : 'aporte_meta',
    }));
    setShowErrors(false);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (hasErrors) {
      setShowErrors(true);
      return;
    }

    const goal = goals.find((g) => g.id === draft.goalId);
    const fallbackDescription = isAporte
      ? `Aporte · ${goal?.title ?? 'Meta'}`
      : defaultRevenueDescription;

    const input: TransactionInput = {
      type: draft.mode,
      amountCents: draft.amountCents,
      date: draft.date,
      description: draft.description.trim() || fallbackDescription,
      category: isAporte ? 'aporte' : 'faturamento',
      goalId: isAporte ? draft.goalId : undefined,
      recurring: false,
    };

    setBusy(true);
    try {
      await addTransactions([input]);
      notify(
        isAporte
          ? 'Aporte registrado.'
          : entryMonth !== month
            ? `Faturamento registrado em ${formatMonthShort(entryMonth)}.`
            : 'Faturamento registrado.',
      );
      setDraft(emptyDraft(month, draft.mode));
      setShowErrors(false);
    } catch (err) {
      notify(toFriendlyError(err, 'Não foi possível salvar o registro.'), 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label={isAporte ? 'Novo aporte em meta' : 'Novo faturamento'}
      className="rounded-[8px] border border-border bg-surface"
    >
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5">
        <SectionLabel>{isAporte ? 'Aporte em meta' : 'Novo faturamento'}</SectionLabel>

        <button
          type="button"
          aria-pressed={isAporte}
          onClick={toggleAporteMode}
          className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[6px] border px-2.5 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors ${
            isAporte
              ? 'border-accent/50 bg-accent/10 text-accent'
              : 'border-border bg-surface-elevated text-text-muted hover:text-text-hero'
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 ${isAporte ? 'bg-accent' : 'border border-text-muted/60'}`}
          />
          <span>Aporte em meta</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4 px-5 py-5">
        {isAporte && (
          <Field label="Meta financeira" htmlFor={ids.goal} error={showErrors ? errors.goal : null}>
            {goals.length === 0 ? (
              <p className="rounded-[6px] border border-dashed border-border bg-bg px-3 py-2.5 text-xs text-text-muted">
                Crie uma meta com valor em R$ no Board para registrar aportes diretos.
              </p>
            ) : (
              <SelectBox
                id={ids.goal}
                value={draft.goalId}
                onChange={(event) => update('goalId', event.target.value)}
                aria-invalid={(showErrors && Boolean(errors.goal)) || undefined}
              >
                <option value="">Selecione uma meta</option>
                {goals.map((goal) => (
                  <option key={goal.id} value={goal.id}>
                    {goal.title}
                  </option>
                ))}
              </SelectBox>
            )}
          </Field>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Valor" htmlFor={ids.amount} error={showErrors ? errors.amount : null}>
            <MoneyInput
              id={ids.amount}
              value={draft.amountCents}
              onChange={(cents) => update('amountCents', cents)}
              invalid={showErrors && Boolean(errors.amount)}
            />
          </Field>
          <Field label="Data" htmlFor={ids.date} error={showErrors ? errors.date : null}>
            <DatePicker
              id={ids.date}
              value={draft.date}
              min={`${month}-01`}
              max={`${month}-${String(daysInMonth(month)).padStart(2, '0')}`}
              onChange={(nextDate) => update('date', nextDate)}
              invalid={showErrors && Boolean(errors.date)}
            />
          </Field>
        </div>

        <Field label="Descrição (opcional)" htmlFor={ids.desc}>
          <input
            id={ids.desc}
            type="text"
            value={draft.description}
            maxLength={80}
            onChange={(event) => update('description', event.target.value)}
            placeholder={
              isAporte
                ? 'Ex.: Reserva do mês'
                : `${defaultRevenueDescription} (padrão se vazio)`
            }
            className={inputClass}
          />
        </Field>

        <div className="flex justify-end gap-2 pt-1">
          {!pristine && (
            <button
              type="button"
              onClick={() => {
                setDraft(emptyDraft(month, draft.mode));
                setShowErrors(false);
              }}
              disabled={busy}
              className={buttonClass('secondary')}
            >
              Limpar
            </button>
          )}
          <button
            type="submit"
            disabled={busy || (isAporte && goals.length === 0)}
            className={buttonClass('primary')}
          >
            {busy
              ? 'Salvando...'
              : isAporte
                ? 'Registrar aporte'
                : 'Registrar faturamento'}
          </button>
        </div>
      </form>
    </section>
  );
}
