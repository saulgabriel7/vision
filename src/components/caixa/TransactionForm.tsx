/**
 * Vision — Caixa: quick entry form (explicit draft)
 * Author: saulgabriel
 */

import { useEffect, useId, useState, type FormEvent } from 'react';
import type { TransactionType, VisionGoal, YearMonth } from '../../types';
import {
  TRANSACTION_TYPE_OPTIONS,
  addMonths,
  dateInMonth,
  daysInMonth,
  defaultDateForMonth,
  formatMonthShort,
  getTransactionTypeMeta,
  getYearEndMonth,
  isISODate,
  monthDiff,
  monthOfDate,
  parseYearMonth,
} from '../../utils';
import { useData, type TransactionInput } from '../DataContext';
import { useToast } from '../Toast';
import { DatePicker, Field, MoneyInput, SectionLabel, SelectBox, buttonClass, inputClass } from '../ui';

interface FormDraft {
  type: TransactionType;
  description: string;
  amountCents: number;
  date: string;
  category: string;
  goalId: string;
  replicate: boolean;
}

const CATEGORY_SUGGESTIONS: Record<TransactionType, string[]> = {
  entrada: ['renda', 'freelance', 'rendimentos', 'reembolso'],
  saida_fixa: ['moradia', 'contas', 'assinaturas', 'saúde', 'educação'],
  saida_variavel: ['mercado', 'transporte', 'lazer', 'restaurantes', 'compras'],
  aporte_meta: ['aporte'],
};

function emptyDraft(month: YearMonth, type: TransactionType = 'entrada'): FormDraft {
  return {
    type,
    description: '',
    amountCents: 0,
    date: defaultDateForMonth(month),
    category: '',
    goalId: '',
    replicate: false,
  };
}

interface TransactionFormProps {
  month: YearMonth;
  goals: readonly VisionGoal[];
}

export function TransactionForm({ month, goals }: TransactionFormProps) {
  const { addTransactions } = useData();
  const { notify } = useToast();
  const ids = { desc: useId(), amount: useId(), date: useId(), category: useId(), goal: useId(), list: useId() };
  const [draft, setDraft] = useState<FormDraft>(() => emptyDraft(month));
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);

  // Keep the draft date inside the selected month
  useEffect(() => {
    setDraft((prev) =>
      monthOfDate(prev.date) === month ? prev : { ...prev, date: defaultDateForMonth(month) },
    );
  }, [month]);

  const update = <K extends keyof FormDraft>(key: K, value: FormDraft[K]) =>
    setDraft((prev) => ({ ...prev, [key]: value }));

  const isAporte = draft.type === 'aporte_meta';
  const canReplicate = draft.type === 'entrada' || draft.type === 'saida_fixa';
  const pristine =
    draft.description === '' &&
    draft.amountCents === 0 &&
    draft.category === '' &&
    draft.goalId === '' &&
    !draft.replicate;

  const errors = {
    amount: draft.amountCents > 0 ? null : 'Informe um valor maior que zero.',
    description: isAporte || draft.description.trim() ? null : 'Descreva o lançamento.',
    goal: !isAporte || draft.goalId ? null : 'Escolha a meta que recebe o aporte.',
    date: !isISODate(draft.date) ? 'Informe uma data válida.' : null,
  };
  const hasErrors = Object.values(errors).some(Boolean);

  const entryMonth = isISODate(draft.date) ? monthOfDate(draft.date) : month;
  const entryYear = parseYearMonth(entryMonth).year;
  const entryYearEnd = getYearEndMonth(entryYear);
  const replicateCount =
    canReplicate && draft.replicate && isISODate(draft.date)
      ? Math.max(0, monthDiff(entryMonth, entryYearEnd))
      : 0;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (hasErrors) {
      setShowErrors(true);
      return;
    }
    const meta = getTransactionTypeMeta(draft.type);
    const goal = goals.find((g) => g.id === draft.goalId);
    const base: TransactionInput = {
      type: draft.type,
      amountCents: draft.amountCents,
      date: draft.date,
      description: draft.description.trim() || `Aporte · ${goal?.title ?? 'Meta'}`,
      category: draft.category.trim() || meta.defaultCategory,
      goalId: isAporte ? draft.goalId : undefined,
      recurring: replicateCount > 0,
    };

    const day = Number(draft.date.slice(8, 10));
    const inputs: TransactionInput[] = [base];
    for (let offset = 1; offset <= replicateCount; offset += 1) {
      inputs.push({ ...base, date: dateInMonth(addMonths(entryMonth, offset), day) });
    }

    setBusy(true);
    try {
      await addTransactions(inputs);
      notify(
        inputs.length > 1
          ? `${inputs.length} lançamentos criados até Dez ${entryYear}.`
          : entryMonth !== month
            ? `Lançado em ${formatMonthShort(entryMonth)}.`
            : 'Lançamento registrado.',
      );
      setDraft(emptyDraft(month, draft.type));
      setShowErrors(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Não foi possível lançar.', 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Novo lançamento" className="rounded-[8px] border border-border bg-surface">
      <div className="border-b border-border px-5 py-3.5">
        <SectionLabel>Lançamento rápido</SectionLabel>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4 px-5 py-5">
        <div
          role="radiogroup"
          aria-label="Tipo de lançamento"
          className="grid grid-cols-2 overflow-hidden rounded-[6px] border border-border bg-border"
          style={{ gap: '1px' }}
        >
          {TRANSACTION_TYPE_OPTIONS.map((option) => {
            const active = draft.type === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    type: option.value,
                    replicate: option.value === 'entrada' || option.value === 'saida_fixa' ? prev.replicate : false,
                  }))
                }
                className={`flex h-10 items-center justify-center gap-2 text-xs font-medium transition-colors ${
                  active ? 'bg-surface-elevated text-text-hero' : 'bg-surface text-text-muted hover:text-text-hero'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 ${active ? 'bg-accent' : 'border border-text-muted/50'}`}
                />
                {option.label}
              </button>
            );
          })}
        </div>

        {isAporte && (
          <Field label="Meta" htmlFor={ids.goal} error={showErrors ? errors.goal : null}>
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
          </Field>
        )}

        <Field
          label={isAporte ? 'Descrição (opcional)' : 'Descrição'}
          htmlFor={ids.desc}
          error={showErrors ? errors.description : null}
        >
          <input
            id={ids.desc}
            type="text"
            value={draft.description}
            maxLength={80}
            onChange={(event) => update('description', event.target.value)}
            placeholder={
              draft.type === 'entrada'
                ? 'Ex.: Salário, projeto, rendimento'
                : draft.type === 'saida_fixa'
                  ? 'Ex.: Aluguel, internet, plano de saúde'
                  : draft.type === 'saida_variavel'
                    ? 'Ex.: Mercado, transporte, lazer'
                    : 'Ex.: Aporte de março'
            }
            aria-invalid={(showErrors && Boolean(errors.description)) || undefined}
            className={inputClass}
          />
        </Field>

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

        {!isAporte && (
          <Field label="Categoria (opcional)" htmlFor={ids.category}>
            <input
              id={ids.category}
              type="text"
              list={ids.list}
              value={draft.category}
              maxLength={40}
              onChange={(event) => update('category', event.target.value)}
              placeholder={getTransactionTypeMeta(draft.type).defaultCategory}
              className={inputClass}
            />
            <datalist id={ids.list}>
              {CATEGORY_SUGGESTIONS[draft.type].map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </Field>
        )}

        {canReplicate && (
          <label className="flex cursor-pointer items-start gap-3 rounded-[6px] border border-border px-3 py-2.5">
            <input
              type="checkbox"
              checked={draft.replicate}
              onChange={(event) => update('replicate', event.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
            />
            <span className="text-sm text-text-hero">
              Repetir mensalmente até Dez {entryYear}
              <span className="mt-0.5 block font-mono text-[11px] text-text-muted tabular-nums">
                {draft.replicate
                  ? `${replicateCount + 1} lançamentos no total`
                  : 'Útil para renda e custos fixos'}
              </span>
            </span>
          </label>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              setDraft(emptyDraft(month, draft.type));
              setShowErrors(false);
            }}
            disabled={pristine || busy}
            className={buttonClass('secondary')}
          >
            Descartar
          </button>
          <button type="submit" disabled={busy} className={buttonClass('primary')}>
            Lançar
          </button>
        </div>
      </form>
    </section>
  );
}
