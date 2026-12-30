/**
 * Vision — Caixa: guided 3-step monthly check-in ritual modal
 * Author: saulgabriel
 */

import { useId, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import type { MonthlyCashflow2027, YearMonth } from '../../types';
import {
  allocateByWeights,
  calculateGoalMetrics,
  formatMonthYear,
  getChecklistProgress,
  isGoalCompleted,
  isMonetaryGoal,
  isWishlistNoPrice,
  parseYearMonth,
  resolveGoalType,
  toFriendlyError,
} from '../../utils';
import { useData } from '../DataContext';
import { useToast } from '../Toast';
import {
  Field,
  ModalShell,
  Money,
  MoneyInput,
  ProgressBar,
  buttonClass,
  iconButton,
  monoLabel,
  textareaClass,
} from '../ui';
import {
  saveMonthlyCheckin,
  type MonthlyCheckinRecord,
} from './monthlyCheckinStorage';

interface MonthlyCheckinModalProps {
  month: YearMonth;
  cashflowMonth: MonthlyCashflow2027;
  existingCheckin: MonthlyCheckinRecord | null;
  onClose: () => void;
  onComplete: (record: MonthlyCheckinRecord) => void;
}

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const STEP_LABELS = ['Retrato do mês', 'Direcionar sobra', 'Fechamento'] as const;

export function MonthlyCheckinModal({
  month,
  cashflowMonth,
  existingCheckin,
  onClose,
  onComplete,
}: MonthlyCheckinModalProps) {
  const { goals, distributeSurplus, referenceMonth } = useData();
  const { notify } = useToast();
  const headingId = useId();
  const noteId = useId();
  const prefersReducedMotion = useReducedMotion();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [note, setNote] = useState<string>(existingCheckin?.note ?? '');
  const [busy, setBusy] = useState(false);

  const { year } = parseYearMonth(month);
  const monthLabel = `${cashflowMonth.fullLabel} ${year}`;
  const availableCents = cashflowMonth.freeCashCents;
  const totalExpensesCents = cashflowMonth.fixedExpenseCents + cashflowMonth.variableExpenseCents;

  const activeGoals = useMemo(() => goals.filter((g) => !g.archived), [goals]);
  const completedGoalsCount = useMemo(
    () => activeGoals.filter(isGoalCompleted).length,
    [activeGoals],
  );

  const eligible = useMemo(
    () =>
      activeGoals
        .filter((g) => isMonetaryGoal(g) && g.currentCents < g.targetCents)
        .map((goal) => ({
          goal,
          remaining: goal.targetCents - goal.currentCents,
          required: calculateGoalMetrics(goal, referenceMonth).requiredMonthlyCents,
        })),
    [activeGoals, referenceMonth],
  );

  const priorityGoals = useMemo(
    () =>
      [...activeGoals]
        .filter((g) => !isGoalCompleted(g))
        .sort((a, b) => {
          const rank = (p: typeof a.priority) => (p === 'alta' ? 0 : p === 'media' ? 1 : 2);
          return rank(a.priority) - rank(b.priority) || a.order - b.order;
        })
        .slice(0, 3),
    [activeGoals],
  );

  const buildAllocation = (strategy: 'ritmo' | 'igual'): Record<string, number> => {
    const values = allocateByWeights(
      Math.max(0, availableCents),
      eligible.map((item) => ({
        weight: strategy === 'ritmo' ? item.required || item.remaining : 1,
        cap: item.remaining,
      })),
    );
    return Object.fromEntries(eligible.map((item, idx) => [item.goal.id, values[idx] ?? 0]));
  };

  const [allocation, setAllocation] = useState<Record<string, number>>(() =>
    availableCents > 0 && eligible.length > 0 ? buildAllocation('ritmo') : {},
  );

  const canAllocate = availableCents > 0 && eligible.length > 0;
  const allocatedTotal = eligible.reduce((sum, item) => sum + (allocation[item.goal.id] ?? 0), 0);
  const leftover = availableCents - allocatedTotal;
  const over = leftover < 0;
  const allocatedCount = eligible.filter((item) => (allocation[item.goal.id] ?? 0) > 0).length;

  const goToStep = (next: 1 | 2 | 3) => {
    setDirection(next >= step ? 1 : -1);
    setStep(next);
  };

  const handleStep2Continue = async () => {
    if (!canAllocate || allocatedTotal <= 0) {
      goToStep(3);
      return;
    }
    if (over) return;

    setBusy(true);
    try {
      await distributeSurplus(
        month,
        eligible.map((item) => ({
          goalId: item.goal.id,
          amountCents: allocation[item.goal.id] ?? 0,
        })),
      );
      setAllocation({});
      notify(
        `Sobra distribuída em ${allocatedCount} ${allocatedCount === 1 ? 'meta' : 'metas'}.`,
      );
      goToStep(3);
    } catch (err) {
      notify(toFriendlyError(err, 'Não foi possível distribuir.'), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleFinish = () => {
    const record = saveMonthlyCheckin(month, note);
    notify(`Check-in de ${cashflowMonth.fullLabel} concluído.`);
    onComplete(record);
    onClose();
  };

  const motionOffset = prefersReducedMotion ? 0 : 12 * direction;
  const motionExit = prefersReducedMotion ? 0 : -12 * direction;
  const motionDuration = prefersReducedMotion ? 0.01 : 0.22;

  return (
    <ModalShell labelledBy={headingId} onRequestClose={onClose} size="lg">
      {/* Header with 3-segment progress indicator */}
      <div className="border-b border-border px-5 py-4 sm:px-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className={`${monoLabel} tabular-nums`}>
              + Check-in mensal · {monthLabel}
            </div>
            <h2 id={headingId} className="font-serif text-3xl leading-tight text-text-hero">
              {STEP_LABELS[step - 1]}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Fechar"
            className={iconButton}
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between gap-3 font-mono text-[10px] uppercase tracking-[0.12em] tabular-nums">
            <span className="text-accent">Passo 0{step} / 03</span>
            <span className="text-text-muted">{STEP_LABELS[step - 1]}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Etapas do check-in">
            {([1, 2, 3] as const).map((idx) => (
              <button
                key={idx}
                type="button"
                disabled={busy || idx >= step}
                onClick={() => idx < step && goToStep(idx)}
                aria-label={`Voltar ao passo ${idx}`}
                aria-current={idx === step ? 'step' : undefined}
                className={`h-[2px] w-full transition-colors duration-200 disabled:cursor-default ${
                  idx <= step ? 'bg-accent' : 'bg-border'
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
        <AnimatePresence mode="wait" initial={false}>
          {step === 1 && (
            <motion.div
              key="checkin-step-1"
              initial={{ opacity: 0, x: motionOffset }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: motionExit }}
              transition={{ duration: motionDuration, ease: EASE }}
              className="space-y-5"
            >
              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[8px] border border-border bg-border">
                <div className="bg-surface px-4 py-4 sm:px-5">
                  <div className={monoLabel}>Entradas</div>
                  <div className="mt-2 font-mono text-xl font-medium text-text-hero tabular-nums sm:text-2xl">
                    <Money
                      cents={cashflowMonth.incomeCents}
                      sign={cashflowMonth.incomeCents > 0 ? 'plus' : undefined}
                    />
                  </div>
                </div>
                <div className="bg-surface px-4 py-4 sm:px-5">
                  <div className={monoLabel}>Saídas totais</div>
                  <div className="mt-2 font-mono text-xl font-medium text-text-hero tabular-nums sm:text-2xl">
                    <Money
                      cents={totalExpensesCents}
                      sign={totalExpensesCents > 0 ? 'minus' : undefined}
                    />
                  </div>
                </div>
                <div className="bg-surface px-4 py-4 sm:px-5">
                  <div className={monoLabel}>Aportes feitos</div>
                  <div className="mt-2 font-mono text-xl font-medium text-text-hero tabular-nums sm:text-2xl">
                    <Money
                      cents={cashflowMonth.contributionCents}
                      sign={cashflowMonth.contributionCents > 0 ? 'minus' : undefined}
                    />
                  </div>
                </div>
                <div className="bg-surface px-4 py-4 sm:px-5">
                  <div className={monoLabel}>Sobra disponível</div>
                  <div
                    className={`mt-2 font-mono text-xl font-medium tabular-nums sm:text-2xl ${
                      availableCents < 0 ? 'text-danger' : 'text-text-hero'
                    }`}
                  >
                    <Money cents={availableCents} />
                  </div>
                </div>
              </div>

              {cashflowMonth.transactionCount === 0 && (
                <p className="rounded-[6px] border border-dashed border-border bg-bg/60 px-4 py-3 text-sm text-text-muted">
                  Nenhum lançamento registrado neste mês ainda — você pode seguir mesmo assim ou lançar no Caixa primeiro.
                </p>
              )}
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="checkin-step-2"
              initial={{ opacity: 0, x: motionOffset }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: motionExit }}
              transition={{ duration: motionDuration, ease: EASE }}
              className="space-y-4"
            >
              {canAllocate ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                    <span className="text-sm text-text-muted">
                      Disponível: <Money cents={availableCents} className="text-text-hero" />
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setAllocation(buildAllocation('ritmo'))}
                        className={buttonClass('secondary', 'sm')}
                      >
                        Proporcional ao ritmo
                      </button>
                      <button
                        type="button"
                        onClick={() => setAllocation(buildAllocation('igual'))}
                        className={buttonClass('secondary', 'sm')}
                      >
                        Igualmente
                      </button>
                      <button
                        type="button"
                        onClick={() => setAllocation({})}
                        className={buttonClass('ghost', 'sm')}
                      >
                        Limpar
                      </button>
                    </div>
                  </div>

                  <ul className="divide-y divide-border rounded-[8px] border border-border">
                    {eligible.map((item) => {
                      const value = allocation[item.goal.id] ?? 0;
                      const inputId = `checkin-dist-${item.goal.id}`;
                      return (
                        <li
                          key={item.goal.id}
                          className="grid gap-3 px-4 py-3.5 sm:grid-cols-[minmax(0,1fr)_190px] sm:items-center"
                        >
                          <div className="min-w-0">
                            <label
                              htmlFor={inputId}
                              className="block truncate font-serif text-xl leading-tight text-text-hero"
                            >
                              {item.goal.title}
                            </label>
                            <p className="mt-0.5 font-mono text-[11px] text-text-muted tabular-nums">
                              Faltam <Money cents={item.remaining} /> · ritmo{' '}
                              <Money cents={item.required} />/mês · prazo{' '}
                              {formatMonthYear(item.goal.targetDate)}
                            </p>
                          </div>
                          <MoneyInput
                            id={inputId}
                            value={value}
                            onChange={(cents) =>
                              setAllocation((prev) => ({ ...prev, [item.goal.id]: cents }))
                            }
                          />
                        </li>
                      );
                    })}
                  </ul>

                  <div className="flex flex-wrap items-baseline justify-between gap-2 font-mono text-xs tabular-nums">
                    <span className="text-text-hero">
                      Alocado <Money cents={allocatedTotal} /> de <Money cents={availableCents} />
                    </span>
                    <span className={over ? 'text-danger' : 'text-text-muted'}>
                      {over ? (
                        <>
                          Excede a sobra em <Money cents={-leftover} />
                        </>
                      ) : (
                        <>
                          Permanece livre <Money cents={leftover} />
                        </>
                      )}
                    </span>
                  </div>
                </>
              ) : (
                <div className="space-y-4">
                  <p className="text-sm leading-relaxed text-text-muted">
                    {availableCents <= 0
                      ? 'Sem sobra para distribuir agora — veja como está o ritmo das suas prioridades.'
                      : 'Todas as metas financeiras estão completas — veja o panorama das suas prioridades.'}
                  </p>

                  {priorityGoals.length === 0 ? (
                    <p className="rounded-[6px] border border-dashed border-border bg-bg/60 px-4 py-4 text-sm text-text-muted">
                      Nenhuma meta em aberto no momento.
                    </p>
                  ) : (
                    <ul className="divide-y divide-border rounded-[8px] border border-border">
                      {priorityGoals.map((goal) => {
                        const metrics = calculateGoalMetrics(goal, referenceMonth);
                        const type = resolveGoalType(goal);
                        const checklist = getChecklistProgress(goal);
                        const wishlistNoPrice = isWishlistNoPrice(goal);
                        return (
                          <li key={goal.id} className="space-y-2.5 px-4 py-3.5">
                            <div className="flex items-baseline justify-between gap-3">
                              <span className="truncate font-serif text-xl leading-tight text-text-hero">
                                {goal.title}
                              </span>
                              <span className="shrink-0 font-mono text-[11px] text-text-muted tabular-nums">
                                {type === 'contador' ? (
                                  `${goal.currentCount} / ${goal.targetCount}${goal.unitLabel ? ` ${goal.unitLabel}` : ''}`
                                ) : type === 'marco' ? (
                                  checklist.total > 0
                                    ? `${checklist.done} / ${checklist.total} etapas`
                                    : 'Em andamento'
                                ) : wishlistNoPrice ? (
                                  'Pendente'
                                ) : (
                                  <>
                                    <Money cents={goal.currentCents} /> /{' '}
                                    <Money cents={goal.targetCents} />
                                  </>
                                )}
                              </span>
                            </div>
                            <ProgressBar
                              percent={metrics.progressPercent}
                              label={`Progresso de ${goal.title}`}
                            />
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="checkin-step-3"
              initial={{ opacity: 0, x: motionOffset }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: motionExit }}
              transition={{ duration: motionDuration, ease: EASE }}
              className="space-y-5"
            >
              <h3 className="font-serif text-2xl leading-tight tracking-tight text-text-hero sm:text-3xl">
                Como você encerra {cashflowMonth.fullLabel}?
              </h3>

              <div className="grid grid-cols-1 gap-px overflow-hidden rounded-[8px] border border-border bg-border sm:grid-cols-2">
                <div className="bg-surface px-4 py-4">
                  <div className={monoLabel}>Total aportado no mês</div>
                  <div className="mt-2 font-mono text-2xl font-medium text-text-hero tabular-nums">
                    <Money cents={cashflowMonth.contributionCents} />
                  </div>
                </div>
                <div className="bg-surface px-4 py-4">
                  <div className={monoLabel}>Metas concluídas no ano</div>
                  <div className="mt-2 font-mono text-2xl font-medium text-text-hero tabular-nums">
                    {String(completedGoalsCount).padStart(2, '0')}
                    <span className="text-text-muted">
                      {' '}
                      / {String(activeGoals.length).padStart(2, '0')}
                    </span>
                  </div>
                </div>
              </div>

              <Field label="Nota do mês (opcional)" htmlFor={noteId}>
                <textarea
                  id={noteId}
                  rows={3}
                  maxLength={320}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="O que funcionou bem neste mês e o que você quer ajustar no próximo?"
                  className={`${textareaClass} min-h-[88px] font-serif text-lg leading-snug`}
                />
              </Field>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3.5 pb-safe sm:px-6">
        {step === 1 ? (
          <>
            <button type="button" onClick={onClose} className={buttonClass('ghost')}>
              Fechar
            </button>
            <button type="button" onClick={() => goToStep(2)} className={buttonClass('primary')}>
              <span>Continuar</span>
              <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </>
        ) : step === 2 ? (
          <>
            <button
              type="button"
              onClick={() => goToStep(1)}
              disabled={busy}
              className={buttonClass('secondary')}
            >
              <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Voltar</span>
            </button>
            <button
              type="button"
              onClick={() => void handleStep2Continue()}
              disabled={busy || (canAllocate && over)}
              className={buttonClass('primary')}
            >
              <span>
                {busy
                  ? 'Aplicando...'
                  : canAllocate
                    ? allocatedTotal > 0
                      ? 'Aplicar aportes e continuar'
                      : 'Pular distribuição'
                    : 'Continuar'}
              </span>
              {!busy && <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.75} />}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => goToStep(2)}
              className={buttonClass('secondary')}
            >
              <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Voltar</span>
            </button>
            <button type="button" onClick={handleFinish} className={buttonClass('primary')}>
              Concluir check-in
            </button>
          </>
        )}
      </div>
    </ModalShell>
  );
}
