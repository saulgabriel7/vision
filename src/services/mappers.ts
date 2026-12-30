/**
 * Vision — Supabase Row <-> Domain Mappers
 * Author: saulgabriel
 *
 * Ensures all int8 monetary fields are normalized to safe integer cents.
 */

import type {
  FinancialTransaction,
  FinancialTransactionRow,
  GoalChecklistItem,
  GoalType,
  VisionGoal,
  VisionGoalRow,
  YearMonth,
} from '../types';
import { DEFAULT_START_MONTH, monthOfDate, toIntegerCents } from '../utils';

function safeGoalType(value: unknown): GoalType {
  return value === 'contador' || value === 'marco' || value === 'financeiro'
    ? value
    : 'financeiro';
}

function safeChecklistItems(value: unknown): GoalChecklistItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is GoalChecklistItem =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as GoalChecklistItem).id === 'string' &&
        typeof (item as GoalChecklistItem).label === 'string' &&
        typeof (item as GoalChecklistItem).done === 'boolean',
    )
    .map((item) => ({
      id: item.id,
      label: item.label,
      done: item.done,
    }));
}

export function mapGoalRow(row: VisionGoalRow, index: number): VisionGoal {
  const rawTargetCount = Number(row.target_count);
  const rawCurrentCount = Number(row.current_count);
  return {
    id: row.id,
    title: row.title,
    goalType: safeGoalType(row.goal_type),
    category: row.category,
    targetCents: toIntegerCents(Number(row.target_amount_cents)),
    currentCents: toIntegerCents(Number(row.current_amount_cents)),
    targetCount: Number.isFinite(rawTargetCount) && rawTargetCount >= 1 ? Math.trunc(rawTargetCount) : 1,
    currentCount: Number.isFinite(rawCurrentCount) && rawCurrentCount >= 0 ? Math.trunc(rawCurrentCount) : 0,
    unitLabel: row.unit_label ?? undefined,
    completedAt: row.completed_at ?? undefined,
    checklistItems: safeChecklistItems(row.checklist_items),
    startDate: (row.created_at?.slice(0, 7) || DEFAULT_START_MONTH) as YearMonth,
    targetDate: row.target_date as YearMonth,
    imageId: row.cover_image_path ?? undefined,
    why: row.motivation_note ?? undefined,
    referenceHtml: row.reference_html ?? undefined,
    order: index,
    archived: row.archived,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapTransactionRow(row: FinancialTransactionRow): FinancialTransaction {
  return {
    id: row.id,
    type: row.type,
    amountCents: toIntegerCents(Number(row.amount_cents)),
    date: row.date,
    month: monthOfDate(row.date),
    description: row.description,
    category: row.category,
    goalId: row.goal_id ?? undefined,
    recurring: false,
    createdAt: row.created_at,
    updatedAt: row.created_at,
  };
}
