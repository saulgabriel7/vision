/**
 * Vision — Editorial DatePicker (Light Editorial / Dark Nature)
 * Author: saulgabriel
 *
 * Replaces native browser <input type="date"> popovers with an editorial,
 * pt-BR calendar rendered in a portal so it never clips inside modals or drawers.
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { inputClass } from './styles';

const MONTHS_FULL_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

const WEEKDAYS_PT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const;

interface DatePickerProps {
  id?: string;
  value: string; // "YYYY-MM-DD"
  onChange: (next: string) => void;
  min?: string; // "YYYY-MM-DD"
  max?: string; // "YYYY-MM-DD"
  invalid?: boolean;
  disabled?: boolean;
  className?: string;
}

function parseISO(iso: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function toISO(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function formatPTBR(iso: string): string {
  const p = parseISO(iso);
  if (!p) return 'Selecionar data';
  return `${String(p.day).padStart(2, '0')}/${String(p.month + 1).padStart(2, '0')}/${p.year}`;
}

function getTodayISO(): string {
  const now = new Date();
  return toISO(now.getFullYear(), now.getMonth(), now.getDate());
}

export function DatePicker({
  id,
  value,
  onChange,
  min,
  max,
  invalid = false,
  disabled = false,
  className = '',
}: DatePickerProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  const parsedValue = useMemo(() => parseISO(value), [value]);
  const [viewYear, setViewYear] = useState<number>(
    () => parsedValue?.year ?? new Date().getFullYear(),
  );
  const [viewMonth, setViewMonth] = useState<number>(
    () => parsedValue?.month ?? new Date().getMonth(),
  );

  // Sync displayed calendar month when value changes externally (e.g. changing month in Caixa)
  useEffect(() => {
    if (parsedValue) {
      setViewYear(parsedValue.year);
      setViewMonth(parsedValue.month);
    }
  }, [parsedValue]);

  const [pos, setPos] = useState<{ top: number; left: number; placement: 'bottom' | 'top' }>({
    top: 0,
    left: 0,
    placement: 'bottom',
  });

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popWidth = 288;
    const popHeight = 328;
    const margin = 12;

    const spaceBelow = window.innerHeight - rect.bottom;
    const placement: 'bottom' | 'top' =
      spaceBelow >= popHeight + margin || spaceBelow >= rect.top ? 'bottom' : 'top';

    const top =
      placement === 'bottom'
        ? Math.min(rect.bottom + 6, window.innerHeight - popHeight - margin)
        : Math.max(margin, rect.top - popHeight - 6);

    const idealLeft = rect.right - popWidth;
    const left = Math.max(margin, Math.min(idealLeft, window.innerWidth - popWidth - margin));

    setPos({ top, left, placement });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, updatePosition]);

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open]);

  const minParsed = useMemo(() => (min ? parseISO(min) : null), [min]);
  const maxParsed = useMemo(() => (max ? parseISO(max) : null), [max]);

  const canGoPrev = useMemo(() => {
    if (!minParsed) return true;
    return viewYear > minParsed.year || (viewYear === minParsed.year && viewMonth > minParsed.month);
  }, [minParsed, viewYear, viewMonth]);

  const canGoNext = useMemo(() => {
    if (!maxParsed) return true;
    return viewYear < maxParsed.year || (viewYear === maxParsed.year && viewMonth < maxParsed.month);
  }, [maxParsed, viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (!canGoPrev) return;
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (!canGoNext) return;
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const isDisabledDay = useCallback(
    (iso: string) => {
      if (min && iso < min) return true;
      if (max && iso > max) return true;
      return false;
    },
    [min, max],
  );

  const todayISO = useMemo(() => getTodayISO(), []);
  const canPickToday = !isDisabledDay(todayISO);

  // Build 42-cell (6-week) calendar grid
  const cells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthTotal = new Date(viewYear, viewMonth, 0).getDate();

    const list: { iso: string; day: number; inMonth: boolean }[] = [];

    // Leading days from previous month
    const prevYear = viewMonth === 0 ? viewYear - 1 : viewYear;
    const prevMonth = viewMonth === 0 ? 11 : viewMonth - 1;
    for (let i = firstWeekday - 1; i >= 0; i -= 1) {
      const d = prevMonthTotal - i;
      list.push({ iso: toISO(prevYear, prevMonth, d), day: d, inMonth: false });
    }

    // Days in current month
    for (let d = 1; d <= totalDays; d += 1) {
      list.push({ iso: toISO(viewYear, viewMonth, d), day: d, inMonth: true });
    }

    // Trailing days from next month to fill 35 or 42 cells cleanly
    const targetLen = list.length <= 35 ? 35 : 42;
    const nextYear = viewMonth === 11 ? viewYear + 1 : viewYear;
    const nextMonth = viewMonth === 11 ? 0 : viewMonth + 1;
    let nextDay = 1;
    while (list.length < targetLen) {
      list.push({ iso: toISO(nextYear, nextMonth, nextDay), day: nextDay, inMonth: false });
      nextDay += 1;
    }

    return list;
  }, [viewYear, viewMonth]);

  const handleSelect = (iso: string) => {
    if (isDisabledDay(iso)) return;
    onChange(iso);
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-invalid={invalid || undefined}
        className={`${inputClass} flex items-center justify-between gap-2 font-mono tabular-nums text-left ${
          open ? 'border-accent ring-2 ring-accent/15' : ''
        } ${className}`}
      >
        <span className={parsedValue ? 'text-text-hero' : 'text-text-muted/60'}>
          {formatPTBR(value)}
        </span>
        <Calendar className="h-4 w-4 shrink-0 text-text-muted" strokeWidth={1.75} />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={popoverRef}
                role="dialog"
                aria-label="Selecionar data"
                initial={{ opacity: 0, y: pos.placement === 'bottom' ? -4 : 4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: pos.placement === 'bottom' ? -4 : 4, scale: 0.98 }}
                transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                style={{ top: pos.top, left: pos.left, width: 288 }}
                className="fixed z-50 overflow-hidden rounded-[8px] border border-border bg-surface-elevated shadow-[0_18px_40px_-12px_rgba(0,0,0,0.28)]"
              >
                {/* Header: Month Year + Navigation */}
                <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
                  <span className="font-serif text-lg leading-none text-text-hero">
                    {MONTHS_FULL_PT[viewMonth]}{' '}
                    <span className="font-mono text-xs text-text-muted tabular-nums">
                      {viewYear}
                    </span>
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={goPrevMonth}
                      disabled={!canGoPrev}
                      aria-label="Mês anterior"
                      className="flex h-7 w-7 items-center justify-center rounded-[5px] border border-border bg-surface text-text-muted transition-colors hover:bg-bg-subtle hover:text-text-hero disabled:opacity-30"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      onClick={goNextMonth}
                      disabled={!canGoNext}
                      aria-label="Próximo mês"
                      className="flex h-7 w-7 items-center justify-center rounded-[5px] border border-border bg-surface text-text-muted transition-colors hover:bg-bg-subtle hover:text-text-hero disabled:opacity-30"
                    >
                      <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>

                {/* Weekday Header + Days Grid */}
                <div className="p-3">
                  <div className="mb-1.5 grid grid-cols-7 text-center">
                    {WEEKDAYS_PT.map((dayLabel, idx) => (
                      <span
                        key={`${dayLabel}-${idx}`}
                        className="py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-text-muted"
                      >
                        {dayLabel}
                      </span>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-0.5">
                    {cells.map((cell) => {
                      const selected = cell.iso === value;
                      const isToday = cell.iso === todayISO;
                      const cellDisabled = isDisabledDay(cell.iso);

                      return (
                        <button
                          key={cell.iso}
                          type="button"
                          disabled={cellDisabled}
                          onClick={() => handleSelect(cell.iso)}
                          aria-pressed={selected}
                          className={`flex h-8 w-full items-center justify-center rounded-[5px] font-mono text-xs tabular-nums transition-colors ${
                            selected
                              ? 'bg-accent font-medium text-accent-contrast'
                              : cellDisabled
                                ? 'text-text-muted/25'
                                : cell.inMonth
                                  ? 'text-text-hero hover:bg-bg-subtle'
                                  : 'text-text-muted/55 hover:bg-bg-subtle hover:text-text-hero'
                          } ${
                            isToday && !selected
                              ? 'border border-milestone/70 text-milestone'
                              : 'border border-transparent'
                          }`}
                        >
                          {cell.day}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Editorial Footer */}
                <div className="flex items-center justify-between border-t border-border bg-bg/50 px-3.5 py-2">
                  {canPickToday ? (
                    <button
                      type="button"
                      onClick={() => handleSelect(todayISO)}
                      className="font-mono text-[11px] uppercase tracking-[0.1em] text-accent transition-opacity hover:opacity-80"
                    >
                      Hoje
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const first = min ?? toISO(viewYear, viewMonth, 1);
                        handleSelect(first);
                      }}
                      className="font-mono text-[11px] uppercase tracking-[0.1em] text-text-muted transition-colors hover:text-text-hero"
                    >
                      1º do mês
                    </button>
                  )}
                  <span className="font-mono text-[10px] text-text-muted">ESC</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
