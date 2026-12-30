/**
 * Vision — Ritmo Page (Mapa Anual de Faturamento & Meses Mais Movimentados)
 * Author: saulgabriel
 */

import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp, useData } from '../components';
import {
  Money,
  PageHeader,
  PageTransition,
  SectionLabel,
  buttonClass,
  iconButton,
  monoLabel,
} from '../components/ui';
import type { YearMonth } from '../types';
import {
  calculateAnnualRevenueSummary,
  formatCentsBRL,
  formatPercentPTBR,
  formatYearMonth,
  parseYearMonth,
} from '../utils';

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function RitmoPage() {
  const { selectedCaixaMonth, openCaixaMonth, privacyMode } = useApp();
  const { transactions, loading, error, referenceMonth } = useData();
  const initialYear = parseYearMonth(selectedCaixaMonth).year;
  const [selectedYear, setSelectedYear] = useState<number>(() => initialYear);
  const [hoveredMonth, setHoveredMonth] = useState<YearMonth | null>(null);

  const revenue = useMemo(
    () => calculateAnnualRevenueSummary(transactions, selectedYear),
    [transactions, selectedYear],
  );

  const refParsed = parseYearMonth(referenceMonth);
  const fallbackMonthIndex =
    selectedYear === refParsed.year ? Math.min(11, Math.max(0, refParsed.month - 1)) : 0;

  const inspectedMonth = useMemo(() => {
    if (hoveredMonth) {
      const found = revenue.months.find((m) => m.month === hoveredMonth);
      if (found) return found;
    }
    return revenue.busiestMonth ?? revenue.months[fallbackMonthIndex] ?? revenue.months[0]!;
  }, [hoveredMonth, revenue, fallbackMonthIndex]);

  const changeYear = (delta: number) => {
    setHoveredMonth(null);
    setSelectedYear((y) => y + delta);
  };

  const defaultMonthForYear = formatYearMonth(
    selectedYear,
    selectedYear === refParsed.year ? refParsed.month : 1,
  );

  return (
    <PageTransition>
      <PageHeader
        indexLabel="03 / 04"
        sectionCode="RITMO"
        title={`Ritmo ${selectedYear}`}
        actions={
          <div className="flex items-center gap-1.5" role="group" aria-label="Selecionar ano">
            <button
              type="button"
              onClick={() => changeYear(-1)}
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
              onClick={() => changeYear(1)}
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

      {/* Synthesis Strip (3 editorial metrics) */}
      <section
        aria-label={`Síntese de faturamento de ${selectedYear}`}
        className="overflow-hidden rounded-[8px] border border-border bg-surface"
      >
        <div className="grid grid-cols-1 gap-px bg-border sm:grid-cols-3">
          <div className="bg-surface px-5 py-5">
            <div className={monoLabel}>Total faturado em {selectedYear}</div>
            <div className="mt-2.5 text-2xl font-medium tracking-tight text-text-hero">
              <Money cents={revenue.totalIncomeCents} />
            </div>
            <p className="mt-1.5 text-xs text-text-muted tabular-nums">
              {revenue.totalEntryCount > 0
                ? `${String(revenue.totalEntryCount).padStart(2, '0')} ${revenue.totalEntryCount === 1 ? 'entrada registrada' : 'entradas registradas'} no ano`
                : `Nenhuma entrada registrada em ${selectedYear}`}
            </p>
          </div>

          <div className="bg-surface px-5 py-5">
            <div className={monoLabel}>Mês mais movimentado</div>
            {revenue.busiestMonth ? (
              <>
                <div className="mt-2.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  <span className="font-serif text-2xl leading-none text-text-hero">
                    {revenue.busiestMonth.fullLabel}
                  </span>
                  <Money
                    cents={revenue.busiestMonth.incomeCents}
                    className="text-base font-medium text-milestone"
                  />
                </div>
                <p className="mt-1.5 text-xs text-text-muted tabular-nums">
                  {revenue.busiestMonth.entryCount}{' '}
                  {revenue.busiestMonth.entryCount === 1 ? 'entrada' : 'entradas'} ·{' '}
                  {formatPercentPTBR(revenue.busiestMonth.shareOfYearPercent)} do faturamento anual
                </p>
              </>
            ) : (
              <>
                <div className="mt-2.5 font-mono text-lg text-text-muted">Sem registros</div>
                <p className="mt-1.5 text-xs text-text-muted">
                  Registre entradas no Caixa para destacar o pico do ano
                </p>
              </>
            )}
          </div>

          <div className="bg-surface px-5 py-5">
            <div className={monoLabel}>Média mensal</div>
            <div className="mt-2.5 text-2xl font-medium tracking-tight text-text-hero">
              {revenue.monthsWithIncome > 0 ? (
                <>
                  <Money cents={revenue.averageMonthlyCents} />
                  <span className="ml-1 font-mono text-sm font-normal text-text-muted">/mês</span>
                </>
              ) : (
                <Money cents={0} />
              )}
            </div>
            <p className="mt-1.5 text-xs text-text-muted tabular-nums">
              {revenue.monthsWithIncome > 0
                ? `Média nos ${revenue.monthsWithIncome} ${revenue.monthsWithIncome === 1 ? 'mês com faturamento' : 'meses com faturamento'}`
                : 'Considera apenas meses com faturamento'}
            </p>
          </div>
        </div>
      </section>

      {loading ? (
        <div className="h-64 animate-pulse rounded-[8px] border border-border bg-surface" />
      ) : (
        <>
          {/* Visual Map Jan — Dez (12 editorial bars) */}
          <section
            aria-label={`Mapa visual de faturamento Jan a Dez ${selectedYear}`}
            className="overflow-hidden rounded-[8px] border border-border bg-surface"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
              <SectionLabel>Mapa Jan — Dez {selectedYear}</SectionLabel>
              <div className="flex flex-wrap items-center gap-4 font-mono text-[10px] uppercase tracking-[0.1em] text-text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="inline-block h-2 w-2 rounded-[2px] bg-milestone" />
                  Top 01
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="inline-block h-2 w-2 rounded-[2px] bg-accent" />
                  Top 02–03
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="inline-block h-2 w-2 rounded-[2px] bg-text-muted/35"
                  />
                  Demais meses
                </span>
              </div>
            </div>

            {/* 12-bar grid */}
            <div
              className="grid grid-cols-12 gap-px bg-border"
              onMouseLeave={() => setHoveredMonth(null)}
            >
              {revenue.months.map((item, index) => {
                const isTop1 = item.rank === 1;
                const isTop2Or3 = item.rank === 2 || item.rank === 3;
                const isTop3 = isTop1 || isTop2Or3;
                const isInspected = inspectedMonth.month === item.month;
                const ratioPercent =
                  item.incomeCents > 0 && revenue.maxMonthIncomeCents > 0
                    ? Math.max(8, Math.round((item.incomeCents / revenue.maxMonthIncomeCents) * 100))
                    : 0;

                const barColor = isTop1
                  ? 'bg-milestone'
                  : isTop2Or3
                    ? 'bg-accent'
                    : item.incomeCents > 0
                      ? 'bg-text-muted/35 group-hover:bg-text-muted/55'
                      : 'bg-border';

                const ariaSummary = `${item.fullLabel} ${selectedYear}: ${formatCentsBRL(item.incomeCents, { privacyMode })}, ${item.entryCount} ${item.entryCount === 1 ? 'entrada' : 'entradas'}. Abrir no Caixa.`;

                return (
                  <button
                    key={item.month}
                    type="button"
                    onClick={() => openCaixaMonth(item.month)}
                    onMouseEnter={() => setHoveredMonth(item.month)}
                    onFocus={() => setHoveredMonth(item.month)}
                    aria-label={ariaSummary}
                    className={`group relative flex cursor-pointer flex-col items-center transition-colors focus:outline-none ${
                      isInspected ? 'bg-bg-subtle/65' : 'bg-surface hover:bg-bg-subtle/45'
                    }`}
                  >
                    {/* Top rank badge */}
                    <div className="flex h-7 w-full items-center justify-center pt-1 font-mono text-[9px] uppercase tracking-[0.06em] sm:text-[10px] tabular-nums">
                      {isTop3 ? (
                        <span
                          className={
                            isTop1 ? 'font-medium text-milestone' : 'font-medium text-accent'
                          }
                        >
                          {String(item.rank).padStart(2, '0')}
                        </span>
                      ) : null}
                    </div>

                    {/* Vertical bar track with hairline guides */}
                    <div className="relative flex h-36 w-full items-end justify-center px-1 pb-0 sm:h-44 sm:px-2.5">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-1/4 border-t border-dashed border-border/55"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-2/4 border-t border-dashed border-border/55"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-3/4 border-t border-dashed border-border/55"
                      />

                      <motion.div
                        key={`${selectedYear}-${item.month}`}
                        aria-hidden="true"
                        initial={{ scaleY: 0 }}
                        animate={{ scaleY: 1 }}
                        transition={{
                          duration: 0.45,
                          delay: index * 0.03,
                          ease: EASE,
                        }}
                        className={`relative z-10 w-full max-w-[30px] origin-bottom rounded-t-[2px] transition-colors ${barColor}`}
                        style={{
                          height: item.incomeCents > 0 ? `${ratioPercent}%` : '2px',
                        }}
                      />
                    </div>

                    {/* Bottom month label + entry count */}
                    <div className="flex w-full flex-col items-center border-t border-border/80 py-2">
                      <span
                        className={`font-mono text-[10px] sm:text-xs tabular-nums ${
                          isTop1
                            ? 'font-medium text-milestone'
                            : isTop2Or3
                              ? 'font-medium text-accent'
                              : isInspected
                                ? 'font-medium text-text-hero'
                                : 'text-text-muted group-hover:text-text-hero'
                        }`}
                      >
                        {item.shortLabel}
                      </span>
                      <span className="mt-0.5 hidden font-mono text-[9px] text-text-muted/80 tabular-nums sm:inline">
                        {item.entryCount > 0 ? `${item.entryCount}x` : '—'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Interactive hover / footer readout */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-bg/45 px-5 py-3">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs">
                <span className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-text-hero tabular-nums">
                  {inspectedMonth.fullLabel} {selectedYear}
                </span>
                {inspectedMonth.rank !== null && inspectedMonth.rank <= 3 && (
                  <span
                    className={`rounded-[4px] border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] tabular-nums ${
                      inspectedMonth.rank === 1
                        ? 'border-milestone/45 text-milestone'
                        : 'border-accent/35 text-accent'
                    }`}
                  >
                    #{String(inspectedMonth.rank).padStart(2, '0')} mais movimentado
                  </span>
                )}
                <Money
                  cents={inspectedMonth.incomeCents}
                  className="text-sm font-medium text-text-hero"
                />
                <span className="font-mono text-[11px] text-text-muted tabular-nums">
                  {inspectedMonth.entryCount}{' '}
                  {inspectedMonth.entryCount === 1 ? 'entrada' : 'entradas'}
                  {inspectedMonth.incomeCents > 0
                    ? ` · ${formatPercentPTBR(inspectedMonth.shareOfYearPercent)} do ano`
                    : ''}
                </span>
              </div>

              <button
                type="button"
                onClick={() => openCaixaMonth(inspectedMonth.month)}
                className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.1em] text-text-muted transition-colors hover:text-accent"
              >
                <span>Abrir {inspectedMonth.shortLabel} no Caixa</span>
                <ArrowUpRight aria-hidden="true" className="h-3 w-3" strokeWidth={1.75} />
              </button>
            </div>
          </section>

          {/* Ranking: Meses mais movimentados */}
          <section
            aria-label="Ranking dos meses mais movimentados"
            className="overflow-hidden rounded-[8px] border border-border bg-surface"
          >
            <div className="border-b border-border px-5 py-3.5">
              <SectionLabel
                aside={
                  <span className="font-mono text-[11px] text-text-muted tabular-nums">
                    {String(revenue.rankedMonths.length).padStart(2, '0')}{' '}
                    {revenue.rankedMonths.length === 1 ? 'mês com movimento' : 'meses com movimento'}
                  </span>
                }
              >
                Meses mais movimentados
              </SectionLabel>
            </div>

            {revenue.rankedMonths.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-text-muted">
                  Sem movimentação em {selectedYear}
                </p>
                <h2 className="mt-2 font-serif text-2xl text-text-hero sm:text-3xl">
                  Nenhum mês com faturamento registrado.
                </h2>
                <div className="mt-6">
                  <button
                    type="button"
                    onClick={() => openCaixaMonth(defaultMonthForYear)}
                    className={buttonClass('primary')}
                  >
                    Registrar faturamento no Caixa
                  </button>
                </div>
              </div>
            ) : (
              <ol className="divide-y divide-border">
                {revenue.rankedMonths.map((item, index) => {
                  const position = String(index + 1).padStart(2, '0');
                  const isFirst = index === 0;
                  const isTopThree = index < 3;
                  const relativeBarWidth =
                    revenue.maxMonthIncomeCents > 0
                      ? Math.max(4, Math.round((item.incomeCents / revenue.maxMonthIncomeCents) * 100))
                      : 0;

                  return (
                    <li key={item.month}>
                      <button
                        type="button"
                        onClick={() => openCaixaMonth(item.month)}
                        aria-label={`${position}º: ${item.fullLabel}, ${item.entryCount} ${item.entryCount === 1 ? 'entrada' : 'entradas'}, ${formatPercentPTBR(item.shareOfYearPercent)} do ano`}
                        className="grid w-full cursor-pointer grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-3 px-5 py-4 text-left transition-colors hover:bg-bg-subtle/50 sm:grid-cols-[44px_minmax(0,1fr)_96px_auto] sm:gap-5"
                      >
                        <span
                          className={`font-mono text-base font-medium tabular-nums sm:text-lg ${
                            isFirst
                              ? 'text-milestone'
                              : isTopThree
                                ? 'text-accent'
                                : 'text-text-muted'
                          }`}
                        >
                          {position}
                        </span>

                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                            <span className="font-serif text-xl leading-tight text-text-hero">
                              {item.fullLabel}
                            </span>
                            <span className="font-mono text-[11px] text-text-muted tabular-nums">
                              {item.entryCount}{' '}
                              {item.entryCount === 1 ? 'entrada' : 'entradas'}
                            </span>
                          </div>
                          <div aria-hidden="true" className="h-[3px] w-full overflow-hidden bg-bg-subtle">
                            <motion.div
                              key={`${selectedYear}-rank-${item.month}`}
                              initial={{ scaleX: 0 }}
                              animate={{ scaleX: relativeBarWidth / 100 }}
                              transition={{
                                duration: 0.45,
                                delay: index * 0.03,
                                ease: EASE,
                              }}
                              className={`h-full w-full origin-left ${
                                isFirst
                                  ? 'bg-milestone'
                                  : isTopThree
                                    ? 'bg-accent'
                                    : 'bg-text-muted/40'
                              }`}
                            />
                          </div>
                        </div>

                        <span className="hidden text-right font-mono text-xs text-text-muted tabular-nums sm:inline">
                          {formatPercentPTBR(item.shareOfYearPercent)}
                        </span>

                        <div className="flex flex-col items-end gap-0.5">
                          <Money
                            cents={item.incomeCents}
                            className="text-sm font-medium text-text-hero sm:text-base"
                          />
                          <span className="font-mono text-[10px] text-text-muted tabular-nums sm:hidden">
                            {formatPercentPTBR(item.shareOfYearPercent)} do ano
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </>
      )}
    </PageTransition>
  );
}
