/**
 * Vision — Supabase Row <-> Domain Mappers
 * Author: saulgabriel
 *
 * Ensures all int8 monetary fields are normalized to safe integer cents.
 */

import type {
  FinancialTransaction,
  FinancialTransactionRow,
  VisionGoal,
  VisionGoalRow,
  YearMonth,
} from '../types';
import { DEFAULT_START_MONTH, monthOfDate, toIntegerCents } from '../utils';

export function mapGoalRow(row: VisionGoalRow, index: number): VisionGoal {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    priority: row.priority,
    targetCents: toIntegerCents(Number(row.target_amount_cents)),
    currentCents: toIntegerCents(Number(row.current_amount_cents)),
    startDate: (row.created_at?.slice(0, 7) || DEFAULT_START_MONTH) as YearMonth,
    targetDate: row.target_date as YearMonth,
    imageId: row.cover_image_path ?? undefined,
    why: row.motivation_note ?? undefined,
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
