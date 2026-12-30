/**
 * Vision — Domain Models
 * Author: saulgabriel
 *
 * All monetary amounts are stored strictly as integer cents (BRL).
 */

/** Monetary value in integer cents (e.g. R$ 1.250,50 === 125050). */
export type Cents = number;

/** Year-Month string formatted as YYYY-MM (e.g. "2027-06"). */
export type YearMonth = `${number}-${string}`;

/** ISO-8601 date (YYYY-MM-DD) or timestamp string. */
export type ISODateString = string;

export type ThemeMode = 'light' | 'dark';

export type NavTabId = 'board' | 'caixa' | 'ritmo' | 'sync';

export type GoalType = 'financeiro' | 'contador' | 'marco';

export interface GoalChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export type GoalCategory =
  | 'patrimonio'
  | 'reserva'
  | 'moradia'
  | 'viagem'
  | 'educacao'
  | 'mobilidade'
  | 'experiencia'
  | 'saude'
  | 'espiritualidade'
  | 'negocios'
  | 'wishlist'
  | 'outro';

export type GoalPaceStatus = 'No ritmo' | 'Acelerar' | 'Concluída';

export type MilestonePercent = 25 | 50 | 75 | 100;

/**
 * Cash flow entry kinds:
 * - entrada: income
 * - saida_fixa: fixed expense
 * - saida_variavel: variable expense
 * - aporte_meta: contribution linked to a VisionGoal
 */
export type TransactionType =
  | 'entrada'
  | 'saida_fixa'
  | 'saida_variavel'
  | 'aporte_meta';

export interface VisionGoal {
  id: string;
  title: string;
  subtitle?: string;
  /** Tracking mode: financial (R$), numeric counter, or qualitative milestone/checklist. */
  goalType: GoalType;
  category: GoalCategory;
  /** Target amount in integer cents (>= 0). Zero allowed for non-financial goals and wishlist without price. */
  targetCents: Cents;
  /** Accumulated amount in integer cents (>= 0). */
  currentCents: Cents;
  /** Numeric target for `contador` goals (>= 1). */
  targetCount: number;
  /** Current count for `contador` goals (>= 0). */
  currentCount: number;
  /** Optional unit label for `contador` goals (e.g. "corridas", "livros"). */
  unitLabel?: string;
  /** Completion timestamp for binary `marco` goals or wishlist items without price. */
  completedAt?: ISODateString;
  /** Optional sub-steps for `marco` goals. */
  checklistItems: GoalChecklistItem[];
  /** Start month of the goal horizon (YYYY-MM), defaults to 2027-01. */
  startDate: YearMonth;
  /** Target completion month (YYYY-MM), e.g. 2027-12. */
  targetDate: YearMonth;
  /** Optional planned monthly contribution in integer cents. */
  plannedMonthlyCents?: Cents;
  /** Reference to an image stored in the IndexedDB `images` store. */
  imageId?: string;
  /** Personal editorial note explaining the goal's purpose. */
  why?: string;
  /** Sanitized AI-generated editorial HTML reference personalized from the goal title. */
  referenceHtml?: string;
  /** Manual display ordering in the Vision Board grid. */
  order: number;
  archived: boolean;
  /** Marks illustrative demo goals (no personal data). */
  demo?: boolean;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface FinancialTransaction {
  id: string;
  type: TransactionType;
  /** Positive amount in integer cents (> 0). */
  amountCents: Cents;
  /** Transaction date in YYYY-MM-DD format. */
  date: string;
  /** Accounting month in YYYY-MM format (e.g. "2027-03"). */
  month: YearMonth;
  description: string;
  category: string;
  /** Linked goal ID when type === 'aporte_meta'. */
  goalId?: string;
  recurring: boolean;
  notes?: string;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export type StoredImageMimeType = 'image/webp' | 'image/jpeg' | 'image/png';

export interface StoredImageRecord {
  id: string;
  blob: Blob;
  mimeType: StoredImageMimeType;
  width: number;
  height: number;
  sizeBytes: number;
  originalName?: string;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface SerializedImageRecord {
  id: string;
  mimeType: StoredImageMimeType;
  /** Full WebP/JPEG data URL (e.g. "data:image/webp;base64,..."). Preferred for snapshots. */
  dataUrl?: string;
  /** Legacy raw base64-encoded image bytes without data URL prefix. */
  dataBase64?: string;
  width: number;
  height: number;
  sizeBytes: number;
  originalName?: string;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export const SNAPSHOT_SCHEMA_VERSION = 1 as const;

export interface VisionBoardSnapshot {
  schemaVersion: typeof SNAPSHOT_SCHEMA_VERSION;
  app: 'vision' | 'horizonte-27';
  owner: 'saulgabriel';
  exportedAt: ISODateString;
  /** Friendly label identifying the exporting device (e.g. "Mac", "iPad", "iPhone"). */
  deviceLabel?: string;
  /** Indicates whether WebP cover images were bundled in this snapshot. */
  includesImages?: boolean;
  goals: VisionGoal[];
  transactions: FinancialTransaction[];
  images: SerializedImageRecord[];
}

export interface MilestoneState {
  percent: MilestonePercent;
  thresholdCents: Cents;
  reached: boolean;
  remainingCents: Cents;
  /** Fractional progress within this 25-point milestone band (0 to 1). */
  bandProgress: number;
}

export interface GoalMetrics {
  goalId: string;
  progressPercent: number;
  rawProgressPercent: number;
  remainingCents: Cents;
  monthsRemaining: number;
  requiredMonthlyCents: Cents;
  status: GoalPaceStatus;
  milestones: MilestoneState[];
  highestMilestoneReached: MilestonePercent | 0;
  nextMilestone: MilestoneState | null;
}

export interface ConsolidatedProgress2027 {
  totalGoals: number;
  activeGoals: number;
  financialGoals: number;
  nonFinancialGoals: number;
  completedGoals: number;
  onTrackGoals: number;
  accelerateGoals: number;
  totalTargetCents: Cents;
  totalCurrentCents: Cents;
  totalRemainingCents: Cents;
  overallProgressPercent: number;
  totalRequiredMonthlyCents: Cents;
  milestones: MilestoneState[];
}

export interface MonthlyCashflow2027 {
  /** Month index 1..12 */
  monthNumber: number;
  /** Formatted as 2027-01 .. 2027-12 */
  month: YearMonth;
  /** Short pt-BR label (Jan .. Dez) */
  shortLabel: string;
  /** Full pt-BR label (Janeiro .. Dezembro) */
  fullLabel: string;
  incomeCents: Cents;
  fixedExpenseCents: Cents;
  variableExpenseCents: Cents;
  /** fixed + variable */
  expenseCents: Cents;
  contributionCents: Cents;
  /** Operational surplus before goal allocations: income - expenses */
  netSurplusCents: Cents;
  /** Sobra disponível do mês: income - expenses - contributions */
  freeCashCents: Cents;
  /** Running cumulative free cash balance from Jan 2027 */
  cumulativeBalanceCents: Cents;
  transactionCount: number;
  /** True when the month has at least one income or expense entry */
  hasOperationalData: boolean;
}

export interface AverageMonthlyAvailable {
  averageCents: Cents;
  monthsWithData: number;
}

export interface MonthlyRevenueSummary {
  /** Month index 1..12 */
  monthNumber: number;
  /** Formatted as YYYY-01 .. YYYY-12 */
  month: YearMonth;
  /** Short pt-BR label (Jan .. Dez) */
  shortLabel: string;
  /** Full pt-BR label (Janeiro .. Dezembro) */
  fullLabel: string;
  /** Sum of `entrada` transactions in integer cents */
  incomeCents: Cents;
  /** Count of `entrada` transactions in the month */
  entryCount: number;
  /** Sum of `aporte_meta` transactions in integer cents */
  contributionCents: Cents;
  /** Count of `aporte_meta` transactions in the month */
  contributionCount: number;
  /** Share of annual revenue (0..100, 1 decimal place) */
  shareOfYearPercent: number;
  /** 1-based ranking among months with revenue, or null if zero */
  rank: number | null;
}

export interface AnnualRevenueSummary {
  year: number;
  totalIncomeCents: Cents;
  totalEntryCount: number;
  monthsWithIncome: number;
  averageMonthlyCents: Cents;
  maxMonthIncomeCents: Cents;
  busiestMonth: MonthlyRevenueSummary | null;
  rankedMonths: MonthlyRevenueSummary[];
  months: MonthlyRevenueSummary[];
}

export type ProjectionSource = 'historico' | 'planejado' | 'nenhum';

export interface GoalProjection {
  goalId: string;
  /** Average monthly contribution pace used for the projection. */
  averageMonthlyCents: Cents;
  source: ProjectionSource;
  /** Projected completion month, or null when there is no pace to project. */
  completionMonth: YearMonth | null;
  completed: boolean;
  /** completion - targetDate in months (positive = late, negative = early). */
  monthsVsTarget: number | null;
  /** True when completion falls on or before Dec 2027. */
  withinHorizon: boolean;
  totalContributedCents: Cents;
}

export interface DatabaseStats {
  goalsCount: number;
  transactionsCount: number;
  imagesCount: number;
  totalImageBytes: number;
}
