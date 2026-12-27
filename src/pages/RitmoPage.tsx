/**
 * Vision — Ritmo Page (Linha do Tempo 2027)
 * Author: saulgabriel
 */

import { useMemo } from 'react';
import { AlertCircle } from 'lucide-react';
import { useApp, useData } from '../components';
import {
  Money,
  PaceBadge,
  PageHeader,
  PageTransition,
  SectionLabel,
  buttonClass,
  monoLabel,
} from '../components/ui';
import type { GoalMetrics, GoalProjection, VisionGoal, YearMonth } from '../types';
import {
  DEFAULT_START_MONTH,
  MONTHS_PT_BR,
  calculateAverageMonthlyAvailable,
  calculateConsolidatedProgress2027,
  calculateGoalMetrics,
  calculateGoalProjection,
  calculateMonthlyCashflow2027,
  formatGoalIndex,
  formatMonthYear,
  formatMonthsDelta,
  monthDiff,
} from '../utils';

interface TimelineRow {
  goal: VisionGoal;
  position: number;
  metrics: GoalMetrics;
  projection: GoalProjection;
}

const PACE_SOURCE_LABEL: Record<GoalProjection['source'], string> = {
  historico: 'média real',
  planejado: 'planejado',
  nenhum: 'sem ritmo',
};

function clampMonthIndex(ym: YearMonth): number {
  const diff = monthDiff(DEFAULT_START_MONTH, ym);
  return Math.min(11, Math.max(0, diff));
}

export function RitmoPage() {
  const { setActiveTab } = useApp();
  const { goals, transactions, loading, error, referenceMonth } = useData();

  const activeGoals = useMemo(() => goals.filter((g) => !g.archived), [goals]);
  const summary = useMemo(
    () => calculateConsolidatedProgress2027(activeGoals, referenceMonth),
    [activeGoals, referenceMonth],
  );
  const cashflow = useMemo(
    () => calculateMonthlyCashflow2027(transactions),
    [transactions],
  );
  const averageAvailable = useMemo(
    () => calculateAverageMonthlyAvailable(cashflow),
    [cashflow],
  );

  const rows: TimelineRow[] = useMemo(
    () =>
      activeGoals.map((goal, index) => ({
        goal,
        position: index + 1,
        metrics: calculateGoalMetrics(goal, referenceMonth),
        projection: calculateGoalProjection(goal, transactions, referenceMonth),
      })),
    [activeGoals, transactions, referenceMonth],
  );

  const requiredMonthly = summary.totalRequiredMonthlyCents;
  const hasCashflowData = averageAvailable.monthsWithData > 0;
  const deficitCents =
    hasCashflowData && requiredMonthly > averageAvailable.averageCents
      ? requiredMonthly - averageAvailable.averageCents
      : 0;
  const showCapacityAlert = activeGoals.length > 0 && deficitCents > 0;

  const refIndex = clampMonthIndex(referenceMonth);
  const closingWithin2027 = rows.filter(
    (r) => !r.projection.completed && r.projection.withinHorizon,
  ).length;
  const after2027Count = rows.filter(
    (r) =>
      !r.projection.completed &&
      r.projection.completionMonth !== null &&
      !r.projection.withinHorizon,
  ).length;

  return (
    <PageTransition>
      <PageHeader
        indexLabel="03 / 04"
        sectionCode="RITMO"
        title="Linha do Tempo 2027"
        subtitle="Projeção mensal de fechamento de cada meta segundo a média atual de aportes e a capacidade livre do seu caixa."
      />

      {error && (
        <p className="rounded-[6px] border border-danger/30 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {/* Sober capacity alert when required monthly contributions exceed average available cash */}
      {showCapacityAlert && (
        <aside
          role="status"
          className="flex flex-col gap-4 rounded-[8px] border border-danger/30 bg-surface px-5 py-4 sm:flex-row sm:items-start sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertCircle
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0 text-danger"
              strokeWidth={1.75}
            />
            <div className="space-y-1">
              <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-danger">
                Pressão no ritmo mensal
              </div>
              <p className="text-sm leading-relaxed text-text-hero">
                A soma dos aportes mensais necessários (
                <Money cents={requiredMonthly} className="text-text-hero" />
                /mês) supera em{' '}
                <Money cents={deficitCents} className="text-danger" />
                /mês a média disponível no seu fluxo de caixa (
                <Money cents={averageAvailable.averageCents} className="text-text-hero" />
                /mês em {averageAvailable.monthsWithData}{' '}
                {averageAvailable.monthsWithData === 1 ? 'mês' : 'meses'} com registros).
              </p>
              <p className="text-xs text-text-muted">
                Considere ajustar prazos no Board ou rever despesas variáveis no Caixa para
                manter o plano sustentável.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 gap-2 sm:pl-4">
            <button
              type="button"
              onClick={() => setActiveTab('caixa')}
              className={buttonClass('secondary', 'sm')}
            >
              Revisar Caixa
            </button>
          </div>
        </aside>
      )}

      {/* Summary strip */}
      <section
        aria-label="Resumo de ritmo e capacidade"
        className="overflow-hidden rounded-[8px] border border-border bg-surface"
      >
        <div className="grid grid-cols-1 gap-px bg-border sm:grid-cols-3">
          <div className="bg-surface px-5 py-5">
            <div className={monoLabel}>Aportes necessários</div>
            <div className="mt-2.5 text-2xl font-medium tracking-tight text-text-hero">
              <Money cents={requiredMonthly} />
              <span className="ml-1 font-mono text-sm font-normal text-text-muted">/mês</span>
            </div>
            <p className="mt-1.5 text-xs text-text-muted">
              Soma pelas datas-alvo de {String(summary.activeGoals).padStart(2, '0')}{' '}
              {summary.activeGoals === 1 ? 'meta ativa' : 'metas ativas'}
            </p>
          </div>

          <div className="bg-surface px-5 py-5">
            <div className={monoLabel}>Média disponível no Caixa</div>
            <div
              className={`mt-2.5 text-2xl font-medium tracking-tight ${
                showCapacityAlert ? 'text-danger' : 'text-text-hero'
              }`}
            >
              {hasCashflowData ? (
                <>
                  <Money cents={averageAvailable.averageCents} />
                  <span className="ml-1 font-mono text-sm font-normal text-text-muted">/mês</span>
                </>
              ) : (
                <span className="font-mono text-lg text-text-muted">Sem registros</span>
              )}
            </div>
            <p className="mt-1.5 text-xs text-text-muted">
              {hasCashflowData
                ? `Baseada em ${averageAvailable.monthsWithData} ${averageAvailable.monthsWithData === 1 ? 'mês' : 'meses'} com entradas ou saídas`
                : 'Lance entradas e saídas no Caixa para comparar'}
            </p>
          </div>

          <div className="bg-surface px-5 py-5">
            <div className={monoLabel}>Fechamento projetado</div>
            <div className="mt-2.5 font-mono text-2xl font-medium tracking-tight text-text-hero tabular-nums">
              {String(closingWithin2027 + summary.completedGoals).padStart(2, '0')}
              <span className="text-text-muted"> / </span>
              {String(summary.activeGoals).padStart(2, '0')}
            </div>
            <p className="mt-1.5 text-xs text-text-muted">
              {after2027Count > 0
                ? `${after2027Count} ${after2027Count === 1 ? 'meta passa' : 'metas passam'} de dez/2027 no ritmo atual`
                : summary.activeGoals === 0
                  ? 'Nenhuma meta cadastrada ainda'
                  : 'Projeção dentro do horizonte de 2027'}
            </p>
          </div>
        </div>
      </section>

      {/* Main 2027 Timeline */}
      {loading ? (
        <div className="h-64 animate-pulse rounded-[8px] border border-border bg-surface" />
      ) : rows.length === 0 ? (
        <div className="relative overflow-hidden rounded-[8px] border border-border bg-surface px-6 py-16 text-center">
          <span aria-hidden="true" className="absolute left-4 top-3 font-mono text-xs text-text-muted/70">
            +
          </span>
          <span aria-hidden="true" className="absolute right-4 top-3 font-mono text-xs text-text-muted/70">
            +
          </span>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-text-muted">
            Jan — Dez 2027
          </p>
          <h2 className="mt-3 font-serif text-3xl text-text-hero sm:text-4xl">
            Nenhuma meta na linha do tempo.
          </h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-text-muted">
            Crie suas metas no Vision Board para visualizar em qual mês cada uma fecha
            conforme seus aportes reais ou planejados.
          </p>
          <div className="mt-7">
            <button
              type="button"
              onClick={() => setActiveTab('board')}
              className={buttonClass('primary')}
            >
              Ir para o Board
            </button>
          </div>
        </div>
      ) : (
        <section
          aria-label="Projeção mensal de Jan a Dez 2027"
          className="overflow-hidden rounded-[8px] border border-border bg-surface"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
            <SectionLabel>Projeção Jan — Dez 2027</SectionLabel>
            <div className="flex flex-wrap items-center gap-4 font-mono text-[10px] uppercase tracking-[0.1em] text-text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="inline-block h-2 w-2 rounded-[2px] bg-accent" />
                Projeção atual
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-2.5 w-[2px] bg-text-hero/70"
                />
                Prazo
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="inline-block h-2 w-2 rounded-[2px] bg-milestone" />
                Concluída
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[780px]">
              {/* Column header: Meta + Jan..Dez */}
              <div className="grid grid-cols-[240px_minmax(0,1fr)] border-b border-border bg-bg-subtle/60">
                <div className="flex items-center justify-between px-5 py-2.5 font-mono text-[10px] uppercase tracking-[0.12em] text-text-muted">
                  <span>Meta</span>
                  <span>Ritmo</span>
                </div>
                <div className="grid grid-cols-12 border-l border-border">
                  {MONTHS_PT_BR.map((m, idx) => {
                    const isRef = idx === refIndex;
                    return (
                      <div
                        key={m.short}
                        className={`relative border-l border-border/60 py-2.5 text-center font-mono text-[10px] uppercase tracking-[0.1em] first:border-l-0 tabular-nums ${
                          isRef ? 'bg-accent/[0.06] text-accent font-medium' : 'text-text-muted'
                        }`}
                      >
                        {m.short}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Goal rows */}
              <ul className="divide-y divide-border">
                {rows.map(({ goal, position, metrics, projection }) => {
                  const targetIdx = clampMonthIndex(goal.targetDate);
                  const targetAfter2027 = monthDiff(goal.targetDate, '2027-12') < 0;
                  const startIdx = clampMonthIndex(
                    monthDiff(goal.startDate, '2027-01') > 0 ? '2027-01' : goal.startDate,
                  );

                  const hasCompletion = projection.completionMonth !== null;
                  const completionIdx = hasCompletion
                    ? clampMonthIndex(projection.completionMonth!)
                    : -1;
                  const barStart = Math.min(startIdx, hasCompletion ? completionIdx : startIdx);
                  const barEnd = hasCompletion
                    ? projection.withinHorizon
                      ? completionIdx
                      : 11
                    : targetIdx;
                  const isLate =
                    !projection.completed &&
                    projection.monthsVsTarget !== null &&
                    projection.monthsVsTarget > 0;
                  const barColor = projection.completed
                    ? 'bg-milestone'
                    : isLate
                      ? 'bg-danger/70'
                      : 'bg-accent';

                  return (
                    <li
                      key={goal.id}
                      className="grid grid-cols-[240px_minmax(0,1fr)] transition-colors hover:bg-bg/50"
                    >
                      {/* Goal info column */}
                      <div className="flex flex-col justify-between gap-2 px-5 py-4">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-mono text-[10px] uppercase tracking-[0.1em] text-text-muted tabular-nums">
                              {formatGoalIndex(position, goal)}
                            </span>
                          </div>
                          <div className="truncate font-serif text-xl leading-tight text-text-hero">
                            {goal.title}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <PaceBadge status={metrics.status} />
                          <span className="font-mono text-[10px] text-text-muted tabular-nums">
                            {projection.completed ? (
                              '100%'
                            ) : projection.averageMonthlyCents > 0 ? (
                              <>
                                <Money cents={projection.averageMonthlyCents} />/mês ·{' '}
                                {PACE_SOURCE_LABEL[projection.source]}
                              </>
                            ) : (
                              'sem histórico'
                            )}
                          </span>
                        </div>
                      </div>

                      {/* 12-month grid */}
                      <div className="flex flex-col justify-center border-l border-border">
                        <div className="relative grid grid-cols-12 h-full min-h-[82px]">
                          {/* Vertical month guides */}
                          {MONTHS_PT_BR.map((m, idx) => (
                            <div
                              key={m.short}
                              className={`border-l border-border/50 first:border-l-0 ${
                                idx === refIndex ? 'bg-accent/[0.03]' : ''
                              }`}
                            />
                          ))}

                          {/* Horizontal projection span */}
                          {(hasCompletion || !projection.completed) && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute top-1/2 -translate-y-1/2 px-1.5"
                              style={{
                                left: `${(barStart / 12) * 100}%`,
                                width: `${((Math.max(barStart, barEnd) - barStart + 1) / 12) * 100}%`,
                              }}
                            >
                              {hasCompletion ? (
                                <div className={`h-[6px] w-full rounded-[2px] ${barColor}`} />
                              ) : (
                                <div className="h-0 w-full border-t border-dashed border-text-muted/45" />
                              )}
                            </div>
                          )}

                          {/* Target deadline hairline marker */}
                          {!targetAfter2027 && (
                            <div
                              title={`Prazo: ${formatMonthYear(goal.targetDate)}`}
                              className="pointer-events-none absolute bottom-4 top-4 w-[2px] bg-text-hero/70"
                              style={{
                                left: `calc(${((targetIdx + 0.5) / 12) * 100}% - 1px)`,
                              }}
                            />
                          )}

                          {/* Projected completion marker */}
                          {hasCompletion && projection.withinHorizon && (
                            <div
                              title={`Fecha em ${formatMonthYear(projection.completionMonth!)}`}
                              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
                              style={{
                                left: `${((completionIdx + 0.5) / 12) * 100}%`,
                              }}
                            >
                              <span
                                className={`block h-3.5 w-3.5 rounded-[3px] border-2 border-surface ${barColor}`}
                              />
                              <span
                                className={`absolute left-1/2 top-5 -translate-x-1/2 whitespace-nowrap font-mono text-[10px] font-medium tabular-nums ${
                                  projection.completed
                                    ? 'text-milestone'
                                    : isLate
                                      ? 'text-danger'
                                      : 'text-accent'
                                }`}
                              >
                                {formatMonthYear(projection.completionMonth!)}
                              </span>
                            </div>
                          )}

                          {/* After-2027 indicator pinned at Dec edge */}
                          {hasCompletion && !projection.withinHorizon && (
                            <div
                              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-[4px] border border-danger/30 bg-surface-elevated px-2 py-1 font-mono text-[10px] text-danger tabular-nums"
                              title={`Projeção fora de 2027: ${formatMonthYear(projection.completionMonth!)}`}
                            >
                              {formatMonthYear(projection.completionMonth!)} →
                            </div>
                          )}

                          {/* No pace hint */}
                          {!hasCompletion && !projection.completed && (
                            <div className="absolute right-3 top-2 font-mono text-[10px] uppercase tracking-[0.08em] text-text-muted">
                              Sem aportes ou valor planejado
                            </div>
                          )}
                        </div>

                        {/* Subtle footer note per goal row */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 bg-bg/30 px-3 py-1.5 font-mono text-[10px] text-text-muted tabular-nums">
                          <span>
                            {projection.completed ? (
                              `Concluída em ${formatMonthYear(projection.completionMonth!)}`
                            ) : projection.completionMonth ? (
                              <>
                                Fecha em{' '}
                                <span className={isLate ? 'text-danger' : 'text-text-hero'}>
                                  {formatMonthYear(projection.completionMonth)}
                                </span>{' '}
                                · {formatMonthsDelta(projection.monthsVsTarget ?? 0)}
                              </>
                            ) : (
                              `Registre aportes ou defina valor planejado para projetar`
                            )}
                          </span>
                          <span>
                            Necessário: <Money cents={metrics.requiredMonthlyCents} />/mês
                          </span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </section>
      )}
    </PageTransition>
  );
}
