/**
 * Vision — Lightweight localStorage persistence for monthly check-in rituals
 * Author: saulgabriel
 */

import type { YearMonth } from '../../types';

export interface MonthlyCheckinRecord {
  completedAt: string;
  note?: string;
}

function storageKey(month: YearMonth): string {
  return `vision:checkin:${month}`;
}

export function readMonthlyCheckin(month: YearMonth): MonthlyCheckinRecord | null {
  try {
    const raw = localStorage.getItem(storageKey(month));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      typeof (parsed as MonthlyCheckinRecord).completedAt === 'string'
    ) {
      const record = parsed as MonthlyCheckinRecord;
      return {
        completedAt: record.completedAt,
        note: typeof record.note === 'string' && record.note.trim() ? record.note.trim() : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveMonthlyCheckin(month: YearMonth, note?: string): MonthlyCheckinRecord {
  const trimmed = note?.trim();
  const record: MonthlyCheckinRecord = {
    completedAt: new Date().toISOString(),
    ...(trimmed ? { note: trimmed } : {}),
  };
  try {
    localStorage.setItem(storageKey(month), JSON.stringify(record));
  } catch {
    // Ignore storage quota/access errors
  }
  return record;
}
