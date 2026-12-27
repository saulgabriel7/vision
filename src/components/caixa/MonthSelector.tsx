/**
 * Vision — Caixa: month selector (Jan .. Dez 2027)
 * Author: saulgabriel
 */

import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { MonthlyCashflow2027, YearMonth } from '../../types';
import { iconButton } from '../ui';

interface MonthSelectorProps {
  months: readonly MonthlyCashflow2027[];
  value: YearMonth;
  onChange: (month: YearMonth) => void;
}

export function MonthSelector({ months, value, onChange }: MonthSelectorProps) {
  const index = months.findIndex((m) => m.month === value);
  const previous = months[index - 1];
  const next = months[index + 1];

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => previous && onChange(previous.month)}
        disabled={!previous}
        aria-label="Mês anterior"
        className={`${iconButton} disabled:opacity-30`}
      >
        <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
      </button>

      <div
        role="tablist"
        aria-label="Competência de 2027"
        className="grid flex-1 grid-cols-6 overflow-hidden rounded-[6px] border border-border bg-border sm:grid-cols-12"
        style={{ gap: '1px' }}
      >
        {months.map((month) => {
          const active = month.month === value;
          return (
            <button
              key={month.month}
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={`${month.fullLabel} de 2027`}
              onClick={() => onChange(month.month)}
              className={`relative flex h-10 items-center justify-center font-mono text-xs tabular-nums transition-colors ${
                active
                  ? 'bg-surface-elevated text-text-hero'
                  : 'bg-surface text-text-muted hover:text-text-hero'
              }`}
            >
              {month.shortLabel}
              {month.transactionCount > 0 && (
                <span
                  aria-hidden="true"
                  className={`absolute bottom-1.5 h-[3px] w-[3px] ${active ? 'bg-accent' : 'bg-text-muted/60'}`}
                />
              )}
              {active && (
                <span aria-hidden="true" className="absolute inset-x-2 top-0 h-[2px] bg-accent" />
              )}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => next && onChange(next.month)}
        disabled={!next}
        aria-label="Próximo mês"
        className={`${iconButton} disabled:opacity-30`}
      >
        <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
      </button>
    </div>
  );
}
