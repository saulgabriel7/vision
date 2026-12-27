/**
 * Vision — Date helpers (pt-BR)
 * Author: saulgabriel
 */

import type { YearMonth } from '../types';
import { MONTHS_PT_BR, isYearMonth, parseYearMonth } from './finance';

const pad = (value: number): string => String(value).padStart(2, '0');

/** "2027-10" -> "10/2027" */
export function formatMonthYear(ym: YearMonth): string {
  const { year, month } = parseYearMonth(ym);
  return `${pad(month)}/${year}`;
}

/** "2027-10" -> "Outubro de 2027" */
export function formatMonthLong(ym: YearMonth): string {
  const { year, month } = parseYearMonth(ym);
  return `${MONTHS_PT_BR[month - 1]?.full ?? ''} de ${year}`;
}

/** "2027-10" -> "Out 2027" */
export function formatMonthShort(ym: YearMonth): string {
  const { year, month } = parseYearMonth(ym);
  return `${MONTHS_PT_BR[month - 1]?.short ?? ''} ${year}`;
}

/** Local calendar date as YYYY-MM-DD. */
export function todayISODate(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function isISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [y, m, d] = value.split('-').map(Number) as [number, number, number];
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

export function monthOfDate(date: string): YearMonth {
  return date.slice(0, 7) as YearMonth;
}

export function daysInMonth(ym: YearMonth): number {
  const { year, month } = parseYearMonth(ym);
  return new Date(year, month, 0).getDate();
}

/** Builds a YYYY-MM-DD in the given month, clamping the day to the month length. */
export function dateInMonth(ym: YearMonth, day: number): string {
  const clamped = Math.min(daysInMonth(ym), Math.max(1, Math.trunc(day)));
  return `${ym}-${pad(clamped)}`;
}

/** Today when it falls inside the month, otherwise the first day of the month. */
export function defaultDateForMonth(ym: YearMonth, now: Date = new Date()): string {
  const today = todayISODate(now);
  return monthOfDate(today) === ym ? today : `${ym}-01`;
}

/** Today when it falls inside the month, otherwise the last day of the month. */
export function closingDateForMonth(ym: YearMonth, now: Date = new Date()): string {
  const today = todayISODate(now);
  return monthOfDate(today) === ym ? today : dateInMonth(ym, 31);
}

/** "2027-01-05" -> "05/01" */
export function formatShortDate(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

/** "2027-01-05" -> "05/01/2027" */
export function formatFullDate(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
}

/** Human description of a months delta relative to a deadline. */
export function formatMonthsDelta(delta: number): string {
  if (delta === 0) {
    return 'no mês do prazo';
  }
  const n = Math.abs(delta);
  const unit = n === 1 ? 'mês' : 'meses';
  return delta < 0 ? `${n} ${unit} antes do prazo` : `${n} ${unit} após o prazo`;
}

export function safeMonthOfDate(date: string): YearMonth | null {
  const month = date.slice(0, 7);
  return isISODate(date) && isYearMonth(month) ? month : null;
}
