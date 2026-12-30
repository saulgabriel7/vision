/**
 * Vision — Financial Calculation Engine
 * Author: saulgabriel
 *
 * Strictly operates in integer cents (BRL) to prevent floating-point drift.
 */

import type {
  AnnualRevenueSummary,
  AverageMonthlyAvailable,
  Cents,
  ConsolidatedProgress2027,
  FinancialTransaction,
  GoalChecklistItem,
  GoalMetrics,
  GoalPaceStatus,
  GoalProjection,
  GoalType,
  MilestonePercent,
  MilestoneState,
  MonthlyCashflow2027,
  MonthlyRevenueSummary,
  ProjectionSource,
  VisionGoal,
  YearMonth,
} from '../types';

export const MILESTONE_PERCENTS: readonly MilestonePercent[] = [
  25, 50, 75, 100,
] as const;

export const HORIZON_YEAR = new Date().getFullYear();
export const DEFAULT_START_MONTH: YearMonth = formatYearMonth(HORIZON_YEAR, 1);
export const DEFAULT_END_MONTH: YearMonth = formatYearMonth(HORIZON_YEAR, 12);

/** Returns YYYY-01 for the given calendar year. */
export function getYearStartMonth(year: number): YearMonth {
  return formatYearMonth(year, 1);
}

/** Returns YYYY-12 for the given calendar year. */
export function getYearEndMonth(year: number): YearMonth {
  return formatYearMonth(year, 12);
}

export const MONTHS_PT_BR: readonly { short: string; full: string }[] = [
  { short: 'Jan', full: 'Janeiro' },
  { short: 'Fev', full: 'Fevereiro' },
  { short: 'Mar', full: 'Março' },
  { short: 'Abr', full: 'Abril' },
  { short: 'Mai', full: 'Maio' },
  { short: 'Jun', full: 'Junho' },
  { short: 'Jul', full: 'Julho' },
  { short: 'Ago', full: 'Agosto' },
  { short: 'Set', full: 'Setembro' },
  { short: 'Out', full: 'Outubro' },
  { short: 'Nov', full: 'Novembro' },
  { short: 'Dez', full: 'Dezembro' },
] as const;

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const brlCompactFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
});

const decimalInputFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const percentFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

/* ==========================================================================
   Money formatting & parsing
   ========================================================================== */

/** Safely normalizes any numeric input into integer cents. */
export function toIntegerCents(value: number): Cents {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.round(value);
}

/**
 * Formats integer cents as pt-BR BRL (e.g. 125050 -> "R$ 1.250,50").
 * When privacyMode is true, returns a clean typographic mask.
 */
export function formatCentsBRL(
  cents: Cents,
  options?: { privacyMode?: boolean; showSign?: boolean },
): string {
  if (options?.privacyMode) {
    return 'R$ •••••';
  }
  const safeCents = toIntegerCents(cents);
  const formatted = brlFormatter.format(safeCents / 100);
  if (options?.showSign && safeCents > 0) {
    return `+${formatted}`;
  }
  return formatted;
}

/** Formats integer cents in compact pt-BR BRL (e.g. 12500000 -> "R$ 125 mil"). */
export function formatCompactBRL(
  cents: Cents,
  options?: { privacyMode?: boolean },
): string {
  if (options?.privacyMode) {
    return 'R$ •••';
  }
  return brlCompactFormatter.format(toIntegerCents(cents) / 100);
}

/** Formats integer cents for editable inputs (e.g. 125050 -> "1.250,50"). */
export function formatCentsInput(cents: Cents): string {
  return decimalInputFormatter.format(toIntegerCents(cents) / 100);
}

/** Formats a percentage value in pt-BR (e.g. 42.5 -> "42,5%"). */
export function formatPercentPTBR(percent: number): string {
  const safe = Number.isFinite(percent) ? percent : 0;
  return `${percentFormatter.format(safe)}%`;
}

/**
 * Parses a pt-BR currency string to integer cents.
 * Accepts "1.250,50", "R$ 1250.50", "1.250" (thousands) and "45,9".
 */
export function parseBRLToCents(raw: string): Cents {
  const trimmed = raw.trim().replace(/[^\d,.+-]/g, '');
  if (!trimmed) {
    return 0;
  }

  const isNegative = trimmed.startsWith('-');
  const unsigned = trimmed.replace(/^[-+]/, '');

  let normalized: string;
  if (unsigned.includes(',')) {
    // Comma is the decimal separator; dots are thousands separators
    normalized = unsigned.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(unsigned)) {
    // Dots grouping exact thousands (e.g. "1.250" or "12.000.000")
    normalized = unsigned.replace(/\./g, '');
  } else {
    normalized = unsigned;
  }

  const numeric = Number(normalized);
  if (!Number.isFinite(numeric)) {
    return 0;
  }

  const cents = Math.round(numeric * 100);
  return isNegative ? -cents : cents;
}

/* ==========================================================================
   Year-month arithmetic
   ========================================================================== */

export function isYearMonth(value: string): value is YearMonth {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

/** Parses a YYYY-MM string into { year, month } (1..12). */
export function parseYearMonth(ym: YearMonth): { year: number; month: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!match) {
    throw new Error(`Formato YYYY-MM inválido: "${ym}".`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    throw new Error(`Mês inválido em "${ym}". Esperado entre 01 e 12.`);
  }
  return { year, month };
}

/** Formats year and 1-indexed month into YYYY-MM. */
export function formatYearMonth(year: number, month: number): YearMonth {
  const clampedMonth = Math.min(12, Math.max(1, Math.trunc(month)));
  return `${Math.trunc(year)}-${String(clampedMonth).padStart(2, '0')}` as YearMonth;
}

/** Returns the current calendar month formatted as YYYY-MM. */
export function getCurrentYearMonth(now: Date = new Date()): YearMonth {
  return formatYearMonth(now.getFullYear(), now.getMonth() + 1);
}

/**
 * Returns signed difference in months: (to - from).
 * Example: monthDiff("2027-01", "2027-12") === 11.
 */
export function monthDiff(from: YearMonth, to: YearMonth): number {
  const a = parseYearMonth(from);
  const b = parseYearMonth(to);
  return (b.year - a.year) * 12 + (b.month - a.month);
}

/** Adds (or subtracts) whole months to a YYYY-MM value. */
export function addMonths(ym: YearMonth, delta: number): YearMonth {
  const { year, month } = parseYearMonth(ym);
  const total = year * 12 + (month - 1) + Math.trunc(delta);
  const nextYear = Math.floor(total / 12);
  const nextMonth = total - nextYear * 12 + 1;
  return formatYearMonth(nextYear, nextMonth);
}

/**
 * Planning reference month based on the real calendar.
 */
export function getPlanningReferenceMonth(now: Date = new Date()): YearMonth {
  return getCurrentYearMonth(now);
}

/** Default month for the cash flow selector, following the current calendar month. */
export function getDefaultCashflowMonth(now: Date = new Date()): YearMonth {
  return getCurrentYearMonth(now);
}

/**
 * Calculates inclusive months remaining from referenceMonth through targetDate.
 * - "2027-01" to "2027-12" => 12
 * - "2027-12" to "2027-12" => 1
 * - "2028-01" to "2027-12" => 0 (deadline passed)
 */
export function calculateMonthsRemaining(
  targetDate: YearMonth,
  referenceMonth: YearMonth = getPlanningReferenceMonth(),
): number {
  const diff = monthDiff(referenceMonth, targetDate);
  if (diff < 0) {
    return 0;
  }
  return diff + 1;
}

/* ==========================================================================
   Goal type helpers & classification
   ========================================================================== */

/** Returns the effective tracking mode, safely defaulting legacy records to `financeiro`. */
export function resolveGoalType(
  goal: { goalType?: GoalType },
): GoalType {
  return goal.goalType === 'contador' || goal.goalType === 'marco' ? goal.goalType : 'financeiro';
}

/** True only for financial goals with a positive BRL target amount. */
export function isMonetaryGoal(
  goal: { goalType?: GoalType; targetCents: Cents },
): boolean {
  return resolveGoalType(goal) === 'financeiro' && Math.max(0, toIntegerCents(goal.targetCents)) > 0;
}

/** True for `financeiro` goals without a defined BRL target (`targetCents === 0`), regardless of category. */
export function isZeroTargetFinancialGoal(
  goal: { goalType?: GoalType; targetCents: Cents },
): boolean {
  return resolveGoalType(goal) === 'financeiro' && Math.max(0, toIntegerCents(goal.targetCents)) === 0;
}

/** Alias kept for backward compatibility with legacy callers. */
export const isWishlistNoPrice = isZeroTargetFinancialGoal;

/** Summarizes checklist completion for `marco` goals. */
export function getChecklistProgress(goal: { checklistItems?: readonly GoalChecklistItem[] }): {
  done: number;
  total: number;
  percent: number;
} {
  const items = Array.isArray(goal.checklistItems) ? goal.checklistItems : [];
  const total = items.length;
  if (total === 0) {
    return { done: 0, total: 0, percent: 0 };
  }
  const done = items.filter((item) => item.done).length;
  return {
    done,
    total,
    percent: Number(((done / total) * 100).toFixed(2)),
  };
}

/** Evaluates completion state for all 3 goal types and explicit `completedAt` closures. */
export function isGoalCompleted(
  goal: {
    goalType?: GoalType;
    targetCents: Cents;
    currentCents: Cents;
    targetCount?: number;
    currentCount?: number;
    completedAt?: string;
    checklistItems?: readonly GoalChecklistItem[];
  },
): boolean {
  const type = resolveGoalType(goal);
  if (type === 'contador') {
    if (goal.completedAt) {
      return true;
    }
    const targetCount = Math.max(1, Math.trunc(goal.targetCount ?? 1));
    const currentCount = Math.max(0, Math.trunc(goal.currentCount ?? 0));
    return currentCount >= targetCount;
  }
  if (type === 'marco') {
    const items = Array.isArray(goal.checklistItems) ? goal.checklistItems : [];
    if (items.length > 0) {
      return items.every((item) => item.done) || Boolean(goal.completedAt);
    }
    return Boolean(goal.completedAt);
  }
  if (goal.completedAt) {
    return true;
  }
  const safeTarget = Math.max(0, toIntegerCents(goal.targetCents));
  const safeCurrent = Math.max(0, toIntegerCents(goal.currentCents));
  if (safeTarget === 0) {
    return false;
  }
  return safeCurrent >= safeTarget;
}

function calculatePercentMilestones(progressPercent: number): MilestoneState[] {
  const clampedPercent = Math.min(100, Math.max(0, progressPercent));
  return MILESTONE_PERCENTS.map((percent, index) => {
    const prevPercent = index === 0 ? 0 : (MILESTONE_PERCENTS[index - 1] ?? 0);
    const width = Math.max(1, percent - prevPercent);
    const reached = clampedPercent >= percent;
    const bandClamped = Math.min(percent, Math.max(prevPercent, clampedPercent));
    const bandProgress = Number(((bandClamped - prevPercent) / width).toFixed(4));
    return {
      percent,
      thresholdCents: 0,
      reached,
      remainingCents: 0,
      bandProgress,
    };
  });
}

/* ==========================================================================
   Goal metrics
   ========================================================================== */

/**
 * Required monthly contribution in integer cents to reach targetCents by targetDate.
 * Uses ceiling division so installments never fall short by rounding cents.
 */
export function calculateRequiredMonthlyContribution(
  targetCents: Cents,
  currentCents: Cents,
  targetDate: YearMonth,
  referenceMonth: YearMonth = getPlanningReferenceMonth(),
): Cents {
  const safeTarget = Math.max(0, toIntegerCents(targetCents));
  const safeCurrent = Math.max(0, toIntegerCents(currentCents));
  const remaining = Math.max(0, safeTarget - safeCurrent);

  if (remaining === 0) {
    return 0;
  }

  const monthsRemaining = calculateMonthsRemaining(targetDate, referenceMonth);
  const divisor = Math.max(1, monthsRemaining);
  return Math.ceil(remaining / divisor);
}

/** Calculates milestone states for 25%, 50%, 75%, and 100%. */
export function calculateMilestones(
  currentCents: Cents,
  targetCents: Cents,
): MilestoneState[] {
  const safeTarget = Math.max(0, toIntegerCents(targetCents));
  const safeCurrent = Math.max(0, toIntegerCents(currentCents));

  return MILESTONE_PERCENTS.map((percent, index) => {
    const thresholdCents = Math.round((safeTarget * percent) / 100);
    const prevPercent = index === 0 ? 0 : (MILESTONE_PERCENTS[index - 1] ?? 0);
    const prevThresholdCents = Math.round((safeTarget * prevPercent) / 100);
    const bandWidth = Math.max(1, thresholdCents - prevThresholdCents);

    const reached = safeTarget > 0 && safeCurrent >= thresholdCents;
    const remainingCents = Math.max(0, thresholdCents - safeCurrent);

    let bandProgress = 0;
    if (safeTarget > 0) {
      const clamped = Math.min(
        thresholdCents,
        Math.max(prevThresholdCents, safeCurrent),
      );
      bandProgress = Number(((clamped - prevThresholdCents) / bandWidth).toFixed(4));
    }

    return { percent, thresholdCents, reached, remainingCents, bandProgress };
  });
}

/** Determines pace status ("No ritmo" | "Acelerar" | "Concluída") for a goal. */
export function calculateGoalPaceStatus(
  goal: Pick<
    VisionGoal,
    'targetCents' | 'currentCents' | 'startDate' | 'targetDate' | 'plannedMonthlyCents'
  > &
    Partial<
      Pick<
        VisionGoal,
        'goalType' | 'targetCount' | 'currentCount' | 'completedAt' | 'checklistItems'
      >
    >,
  referenceMonth: YearMonth = getPlanningReferenceMonth(),
): GoalPaceStatus {
  const goalType = resolveGoalType(goal);

  if (isGoalCompleted(goal)) {
    return 'Concluída';
  }

  if (goalType === 'contador') {
    if (monthDiff(referenceMonth, goal.targetDate) < 0) {
      return 'Acelerar';
    }
    const startMonth = goal.startDate || DEFAULT_START_MONTH;
    if (monthDiff(startMonth, referenceMonth) < 0) {
      return 'No ritmo';
    }
    const targetCount = Math.max(1, Math.trunc(goal.targetCount ?? 1));
    const currentCount = Math.max(0, Math.trunc(goal.currentCount ?? 0));
    const totalMonths = Math.max(1, monthDiff(startMonth, goal.targetDate) + 1);
    const elapsedCompletedMonths = Math.max(0, monthDiff(startMonth, referenceMonth));
    const expectedCount = Math.floor((targetCount * elapsedCompletedMonths) / totalMonths);
    return currentCount >= expectedCount ? 'No ritmo' : 'Acelerar';
  }

  if (goalType === 'marco') {
    return monthDiff(referenceMonth, goal.targetDate) < 0 ? 'Acelerar' : 'No ritmo';
  }

  const safeTarget = Math.max(0, toIntegerCents(goal.targetCents));
  const safeCurrent = Math.max(0, toIntegerCents(goal.currentCents));

  // Financial goal without defined target value: calm "No ritmo" until marked as completed
  if (safeTarget === 0) {
    return goal.completedAt ? 'Concluída' : 'No ritmo';
  }

  // Deadline already passed without full completion
  if (monthDiff(referenceMonth, goal.targetDate) < 0) {
    return 'Acelerar';
  }

  const requiredMonthly = calculateRequiredMonthlyContribution(
    safeTarget,
    safeCurrent,
    goal.targetDate,
    referenceMonth,
  );

  // Declared planned monthly contribution cannot cover what's needed
  if (
    typeof goal.plannedMonthlyCents === 'number' &&
    goal.plannedMonthlyCents > 0 &&
    requiredMonthly > toIntegerCents(goal.plannedMonthlyCents)
  ) {
    return 'Acelerar';
  }

  const startMonth = goal.startDate || DEFAULT_START_MONTH;
  if (monthDiff(startMonth, referenceMonth) < 0) {
    return 'No ritmo';
  }

  const totalMonths = Math.max(1, monthDiff(startMonth, goal.targetDate) + 1);
  const elapsedCompletedMonths = Math.max(0, monthDiff(startMonth, referenceMonth));
  const expectedCents = Math.floor((safeTarget * elapsedCompletedMonths) / totalMonths);

  return safeCurrent >= expectedCents ? 'No ritmo' : 'Acelerar';
}

/** Computes full derived metrics for a single VisionGoal (all 3 goal types + wishlist). */
export function calculateGoalMetrics(
  goal: VisionGoal,
  referenceMonth: YearMonth = getPlanningReferenceMonth(),
): GoalMetrics {
  const goalType = resolveGoalType(goal);
  const monthsRemaining = calculateMonthsRemaining(goal.targetDate, referenceMonth);
  const status = calculateGoalPaceStatus(goal, referenceMonth);

  if (!isMonetaryGoal(goal)) {
    let rawProgressPercent = 0;

    if (goalType === 'contador') {
      const targetCount = Math.max(1, Math.trunc(goal.targetCount ?? 1));
      const currentCount = Math.max(0, Math.trunc(goal.currentCount ?? 0));
      const computedPercent = Number(((currentCount / targetCount) * 100).toFixed(2));
      rawProgressPercent = goal.completedAt ? Math.max(100, computedPercent) : computedPercent;
    } else if (goalType === 'marco') {
      const checklist = getChecklistProgress(goal);
      rawProgressPercent = goal.completedAt
        ? 100
        : checklist.total > 0
          ? checklist.percent
          : 0;
    } else {
      // financeiro with targetCents === 0 (wishlist without price)
      rawProgressPercent = goal.completedAt ? 100 : 0;
    }

    const progressPercent = Math.min(100, Math.max(0, rawProgressPercent));
    const milestones = calculatePercentMilestones(progressPercent);
    const reachedMilestones = milestones.filter((m) => m.reached);
    const highestMilestoneReached: MilestonePercent | 0 =
      reachedMilestones.length > 0
        ? (reachedMilestones[reachedMilestones.length - 1]?.percent ?? 0)
        : 0;
    const nextMilestone = milestones.find((m) => !m.reached) ?? null;

    return {
      goalId: goal.id,
      progressPercent,
      rawProgressPercent,
      remainingCents: 0,
      monthsRemaining,
      requiredMonthlyCents: 0,
      status,
      milestones,
      highestMilestoneReached,
      nextMilestone,
    };
  }

  const safeTarget = Math.max(0, toIntegerCents(goal.targetCents));
  const safeCurrent = Math.max(0, toIntegerCents(goal.currentCents));
  const manuallyCompleted = Boolean(goal.completedAt);
  const remainingCents = manuallyCompleted ? 0 : Math.max(0, safeTarget - safeCurrent);

  const computedProgressPercent =
    safeTarget > 0 ? Number(((safeCurrent / safeTarget) * 100).toFixed(2)) : 0;
  const rawProgressPercent = manuallyCompleted
    ? Math.max(100, computedProgressPercent)
    : computedProgressPercent;
  const progressPercent = Math.min(100, Math.max(0, rawProgressPercent));

  const requiredMonthlyCents = manuallyCompleted
    ? 0
    : calculateRequiredMonthlyContribution(
        safeTarget,
        safeCurrent,
        goal.targetDate,
        referenceMonth,
      );
  const milestones = calculateMilestones(safeCurrent, safeTarget);

  const reachedMilestones = milestones.filter((m) => m.reached);
  const highestMilestoneReached: MilestonePercent | 0 =
    reachedMilestones.length > 0
      ? (reachedMilestones[reachedMilestones.length - 1]?.percent ?? 0)
      : 0;

  const nextMilestone = milestones.find((m) => !m.reached) ?? null;

  return {
    goalId: goal.id,
    progressPercent,
    rawProgressPercent,
    remainingCents,
    monthsRemaining,
    requiredMonthlyCents,
    status,
    milestones,
    highestMilestoneReached,
    nextMilestone,
  };
}

/**
 * Consolidated 2027 progress across all active (non-archived) VisionGoals.
 * Financial totals (R$) strictly include only `financeiro` goals with `targetCents > 0`.
 */
export function calculateConsolidatedProgress2027(
  goals: readonly VisionGoal[],
  referenceMonth: YearMonth = getPlanningReferenceMonth(),
): ConsolidatedProgress2027 {
  const active = goals.filter((g) => !g.archived);

  let financialGoals = 0;
  let nonFinancialGoals = 0;
  let totalTargetCents = 0;
  let totalCurrentCents = 0;
  let totalRemainingCents = 0;
  let totalRequiredMonthlyCents = 0;
  let completedGoals = 0;
  let onTrackGoals = 0;
  let accelerateGoals = 0;

  for (const goal of active) {
    const metrics = calculateGoalMetrics(goal, referenceMonth);

    if (isMonetaryGoal(goal)) {
      financialGoals += 1;
      totalTargetCents += Math.max(0, toIntegerCents(goal.targetCents));
      totalCurrentCents += Math.max(0, toIntegerCents(goal.currentCents));
      totalRemainingCents += metrics.remainingCents;
      totalRequiredMonthlyCents += metrics.requiredMonthlyCents;
    } else {
      nonFinancialGoals += 1;
    }

    if (metrics.status === 'Concluída') {
      completedGoals += 1;
    } else if (metrics.status === 'No ritmo') {
      onTrackGoals += 1;
    } else {
      accelerateGoals += 1;
    }
  }

  // Over-funding one goal must not hide deficits in another one
  const cappedFunded = Math.max(0, totalTargetCents - totalRemainingCents);
  const overallProgressPercent =
    totalTargetCents > 0
      ? Number(((cappedFunded / totalTargetCents) * 100).toFixed(1))
      : 0;

  return {
    totalGoals: goals.length,
    activeGoals: active.length,
    financialGoals,
    nonFinancialGoals,
    completedGoals,
    onTrackGoals,
    accelerateGoals,
    totalTargetCents,
    totalCurrentCents,
    totalRemainingCents,
    overallProgressPercent,
    totalRequiredMonthlyCents,
    milestones: calculateMilestones(cappedFunded, totalTargetCents),
  };
}

/* ==========================================================================
   Cash flow
   ========================================================================== */

/**
 * Monthly income, fixed/variable expenses, goal contributions, operational surplus,
 * free cash (sobra disponível) and cumulative balance from Jan to Dec 2027.
 */
export function calculateMonthlyCashflow2027(
  transactions: readonly FinancialTransaction[],
  year: number = new Date().getFullYear(),
): MonthlyCashflow2027[] {
  interface Bucket {
    income: Cents;
    fixed: Cents;
    variable: Cents;
    contribution: Cents;
    count: number;
  }

  const buckets = new Map<YearMonth, Bucket>();
  for (let m = 1; m <= 12; m += 1) {
    buckets.set(formatYearMonth(year, m), {
      income: 0,
      fixed: 0,
      variable: 0,
      contribution: 0,
      count: 0,
    });
  }

  for (const tx of transactions) {
    const monthKey = (tx.month || tx.date.slice(0, 7)) as YearMonth;
    const bucket = buckets.get(monthKey);
    if (!bucket) {
      continue;
    }

    const amount = Math.max(0, toIntegerCents(tx.amountCents));
    switch (tx.type) {
      case 'entrada':
        bucket.income += amount;
        break;
      case 'saida_fixa':
        bucket.fixed += amount;
        break;
      case 'saida_variavel':
        bucket.variable += amount;
        break;
      case 'aporte_meta':
        bucket.contribution += amount;
        break;
    }
    bucket.count += 1;
  }

  let runningBalance = 0;
  const result: MonthlyCashflow2027[] = [];

  for (let m = 1; m <= 12; m += 1) {
    const month = formatYearMonth(year, m);
    const bucket = buckets.get(month)!;
    const labels = MONTHS_PT_BR[m - 1]!;

    const expenseCents = bucket.fixed + bucket.variable;
    const netSurplusCents = bucket.income - expenseCents;
    const freeCashCents = netSurplusCents - bucket.contribution;
    runningBalance += freeCashCents;

    result.push({
      monthNumber: m,
      month,
      shortLabel: labels.short,
      fullLabel: labels.full,
      incomeCents: bucket.income,
      fixedExpenseCents: bucket.fixed,
      variableExpenseCents: bucket.variable,
      expenseCents,
      contributionCents: bucket.contribution,
      netSurplusCents,
      freeCashCents,
      cumulativeBalanceCents: runningBalance,
      transactionCount: bucket.count,
      hasOperationalData: bucket.income > 0 || expenseCents > 0,
    });
  }

  return result;
}

/**
 * Annual and monthly revenue summary (strictly `entrada` / faturamento entries,
 * plus optional `aporte_meta` counts/sums per month) for a given calendar year.
 */
export function calculateAnnualRevenueSummary(
  transactions: readonly FinancialTransaction[],
  year: number = new Date().getFullYear(),
): AnnualRevenueSummary {
  interface RevenueBucket {
    incomeCents: Cents;
    entryCount: number;
    contributionCents: Cents;
    contributionCount: number;
  }

  const buckets = new Map<YearMonth, RevenueBucket>();
  for (let m = 1; m <= 12; m += 1) {
    buckets.set(formatYearMonth(year, m), {
      incomeCents: 0,
      entryCount: 0,
      contributionCents: 0,
      contributionCount: 0,
    });
  }

  for (const tx of transactions) {
    const monthKey = (tx.month || tx.date.slice(0, 7)) as YearMonth;
    const bucket = buckets.get(monthKey);
    if (!bucket) {
      continue;
    }

    const amount = Math.max(0, toIntegerCents(tx.amountCents));
    if (amount <= 0) {
      continue;
    }

    if (tx.type === 'entrada') {
      bucket.incomeCents += amount;
      bucket.entryCount += 1;
    } else if (tx.type === 'aporte_meta') {
      bucket.contributionCents += amount;
      bucket.contributionCount += 1;
    }
  }

  let totalIncomeCents = 0;
  let totalEntryCount = 0;
  for (const bucket of buckets.values()) {
    totalIncomeCents += bucket.incomeCents;
    totalEntryCount += bucket.entryCount;
  }

  const months: MonthlyRevenueSummary[] = [];
  for (let m = 1; m <= 12; m += 1) {
    const month = formatYearMonth(year, m);
    const bucket = buckets.get(month)!;
    const labels = MONTHS_PT_BR[m - 1]!;
    const shareOfYearPercent =
      totalIncomeCents > 0
        ? Number(((bucket.incomeCents / totalIncomeCents) * 100).toFixed(1))
        : 0;

    months.push({
      monthNumber: m,
      month,
      shortLabel: labels.short,
      fullLabel: labels.full,
      incomeCents: bucket.incomeCents,
      entryCount: bucket.entryCount,
      contributionCents: bucket.contributionCents,
      contributionCount: bucket.contributionCount,
      shareOfYearPercent,
      rank: null,
    });
  }

  const rankedMonths = months
    .filter((item) => item.incomeCents > 0)
    .sort(
      (a, b) =>
        b.incomeCents - a.incomeCents ||
        b.entryCount - a.entryCount ||
        a.monthNumber - b.monthNumber,
    );

  rankedMonths.forEach((item, index) => {
    item.rank = index + 1;
  });

  const monthsWithIncome = rankedMonths.length;
  const averageMonthlyCents =
    monthsWithIncome > 0 ? Math.round(totalIncomeCents / monthsWithIncome) : 0;
  const maxMonthIncomeCents = rankedMonths[0]?.incomeCents ?? 0;
  const busiestMonth = rankedMonths[0] ?? null;

  return {
    year,
    totalIncomeCents,
    totalEntryCount,
    monthsWithIncome,
    averageMonthlyCents,
    maxMonthIncomeCents,
    busiestMonth,
    rankedMonths,
    months,
  };
}

/**
 * Average monthly capacity (income - expenses) across months with recorded
 * income or expense entries.
 */
export function calculateAverageMonthlyAvailable(
  cashflow: readonly MonthlyCashflow2027[],
): AverageMonthlyAvailable {
  const withData = cashflow.filter((m) => m.hasOperationalData);
  if (withData.length === 0) {
    return { averageCents: 0, monthsWithData: 0 };
  }
  const total = withData.reduce((sum, m) => sum + m.netSurplusCents, 0);
  return {
    averageCents: Math.round(total / withData.length),
    monthsWithData: withData.length,
  };
}

/* ==========================================================================
   Projections
   ========================================================================== */

/**
 * Month in which a remaining amount is covered by a constant monthly contribution,
 * starting at startMonth (inclusive). Returns null when monthly <= 0.
 */
export function projectCompletionMonth(
  remainingCents: Cents,
  monthlyCents: Cents,
  startMonth: YearMonth,
): YearMonth | null {
  const remaining = Math.max(0, toIntegerCents(remainingCents));
  if (remaining === 0) {
    return startMonth;
  }
  const monthly = toIntegerCents(monthlyCents);
  if (monthly <= 0) {
    return null;
  }
  const months = Math.ceil(remaining / monthly);
  return addMonths(startMonth, months - 1);
}

/**
 * Projects when a goal closes at its current average contribution pace.
 * Pace source order: contribution history, then planned monthly amount.
 */
export function calculateGoalProjection(
  goal: VisionGoal,
  transactions: readonly FinancialTransaction[],
  referenceMonth: YearMonth = getPlanningReferenceMonth(),
  horizonYear?: number,
): GoalProjection {
  const endOfHorizon = getYearEndMonth(horizonYear ?? parseYearMonth(referenceMonth).year);

  if (!isMonetaryGoal(goal)) {
    const completed = isGoalCompleted(goal);
    return {
      goalId: goal.id,
      averageMonthlyCents: 0,
      source: 'nenhum',
      completionMonth: completed ? referenceMonth : null,
      completed,
      monthsVsTarget: null,
      withinHorizon: completed,
      totalContributedCents: 0,
    };
  }

  const safeTarget = Math.max(0, toIntegerCents(goal.targetCents));
  const safeCurrent = Math.max(0, toIntegerCents(goal.currentCents));
  const remaining = Math.max(0, safeTarget - safeCurrent);

  const goalTransactions = transactions.filter(
    (tx) => tx.type === 'aporte_meta' && tx.goalId === goal.id,
  );
  const months = goalTransactions
    .map((tx) => tx.month || tx.date.slice(0, 7))
    .filter(isYearMonth)
    .sort();
  const totalContributedCents = goalTransactions.reduce(
    (sum, tx) => sum + Math.max(0, toIntegerCents(tx.amountCents)),
    0,
  );
  const firstMonth = months[0];
  const lastMonth = months[months.length - 1];

  const buildResult = (
    averageMonthlyCents: Cents,
    source: ProjectionSource,
    completionMonth: YearMonth | null,
    completed: boolean,
  ): GoalProjection => ({
    goalId: goal.id,
    averageMonthlyCents,
    source,
    completionMonth,
    completed,
    monthsVsTarget: completionMonth ? monthDiff(goal.targetDate, completionMonth) : null,
    withinHorizon: completionMonth
      ? monthDiff(completionMonth, endOfHorizon) >= 0
      : false,
    totalContributedCents,
  });

  const completedStampMonth =
    goal.completedAt && isYearMonth(goal.completedAt.slice(0, 7))
      ? (goal.completedAt.slice(0, 7) as YearMonth)
      : null;

  if ((safeTarget > 0 && remaining === 0) || Boolean(goal.completedAt)) {
    return buildResult(
      0,
      'nenhum',
      completedStampMonth ?? lastMonth ?? referenceMonth,
      true,
    );
  }

  if (firstMonth && lastMonth && totalContributedCents > 0) {
    const previousReference = addMonths(referenceMonth, -1);
    const windowEnd =
      monthDiff(lastMonth, previousReference) > 0 ? previousReference : lastMonth;
    const span = Math.max(1, monthDiff(firstMonth, windowEnd) + 1);
    const average = Math.floor(totalContributedCents / span);
    const afterLast = addMonths(lastMonth, 1);
    const start = monthDiff(referenceMonth, afterLast) > 0 ? afterLast : referenceMonth;
    return buildResult(
      average,
      'historico',
      projectCompletionMonth(remaining, average, start),
      false,
    );
  }

  const planned = toIntegerCents(goal.plannedMonthlyCents ?? 0);
  if (planned > 0) {
    return buildResult(
      planned,
      'planejado',
      projectCompletionMonth(remaining, planned, referenceMonth),
      false,
    );
  }

  return buildResult(0, 'nenhum', null, false);
}

/* ==========================================================================
   Allocation
   ========================================================================== */

/**
 * Splits totalCents across items proportionally to their weights, never exceeding
 * each item's cap. Leftover cents are redistributed to items that still have room.
 * When all weights are zero, the split is equal.
 */
export function allocateByWeights(
  totalCents: Cents,
  items: readonly { weight: number; cap: Cents }[],
): Cents[] {
  const result = items.map(() => 0);
  let remaining = Math.max(0, Math.floor(totalCents));
  let active = items
    .map((_, i) => i)
    .filter((i) => (items[i]?.cap ?? 0) > 0);

  while (remaining > 0 && active.length > 0) {
    const weights = active.map((i) => Math.max(0, items[i]?.weight ?? 0));
    const weightSum = weights.reduce((a, b) => a + b, 0);
    const useEqual = weightSum <= 0;
    const divisor = useEqual ? active.length : weightSum;

    let distributed = 0;
    active.forEach((i, k) => {
      const weight = useEqual ? 1 : (weights[k] ?? 0);
      const share = Math.floor(remaining * (weight / divisor));
      const room = (items[i]?.cap ?? 0) - (result[i] ?? 0);
      const give = Math.max(0, Math.min(share, room));
      result[i] = (result[i] ?? 0) + give;
      distributed += give;
    });
    remaining -= distributed;
    active = active.filter((i) => (result[i] ?? 0) < (items[i]?.cap ?? 0));

    if (distributed === 0 && remaining > 0) {
      // Remaining cents smaller than the item count: hand out one by one by weight
      const order = [...active].sort(
        (a, b) => (items[b]?.weight ?? 0) - (items[a]?.weight ?? 0),
      );
      for (const i of order) {
        if (remaining === 0) break;
        result[i] = (result[i] ?? 0) + 1;
        remaining -= 1;
      }
      active = active.filter((i) => (result[i] ?? 0) < (items[i]?.cap ?? 0));
    }
  }

  return result;
}
