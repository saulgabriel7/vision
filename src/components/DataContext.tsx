/**
 * Vision — Supabase Data Context (Realtime + visibilitychange sync)
 * Author: saulgabriel
 *
 * Manages authenticated user goals, transactions, private cover uploads
 * (`goal-covers/{userId}/{goalId}.webp`), atomic contribution RPCs, and
 * live synchronization between iPhone, iPad, and Mac.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  clearSignedCoverUrlCache,
  coverGenerationService,
  goalGuideService,
  goalsService,
  invalidateSignedCoverUrl,
  storageService,
  subscribeToUserDataSync,
  transactionsService,
  type SyncStatus,
} from '../services';
import type {
  Cents,
  FinancialTransaction,
  GoalCategory,
  GoalChecklistItem,
  GoalType,
  StoredImageMimeType,
  TransactionType,
  VisionGoal,
  YearMonth,
} from '../types';
import {
  addMonths,
  buildDemoGoals,
  closingDateForMonth,
  getPlanningReferenceMonth,
  isGoalCompleted,
  isISODate,
  isMonetaryGoal,
  resolveGoalType,
  toFriendlyError,
} from '../utils';
import { useAuth } from './AuthContext';
import { useToast } from './Toast';

export interface GoalInput {
  title: string;
  subtitle?: string;
  goalType: GoalType;
  category: GoalCategory;
  targetCents: Cents;
  currentCents: Cents;
  targetCount: number;
  currentCount: number;
  unitLabel?: string;
  completedAt?: string | null;
  checklistItems: GoalChecklistItem[];
  targetDate: YearMonth;
  plannedMonthlyCents?: Cents;
  why?: string;
}

export interface CoverImageInput {
  blob: Blob;
  mimeType: StoredImageMimeType;
  width: number;
  height: number;
  sizeBytes: number;
  originalName?: string;
}

export type CoverChange =
  | { kind: 'keep' }
  | { kind: 'remove' }
  | { kind: 'replace'; image: CoverImageInput };

export interface TransactionInput {
  type: TransactionType;
  amountCents: Cents;
  date: string;
  description: string;
  category: string;
  goalId?: string;
  recurring: boolean;
  notes?: string;
}

export interface SurplusAllocation {
  goalId: string;
  amountCents: Cents;
}

interface DataContextValue {
  loading: boolean;
  error: string | null;
  goals: VisionGoal[];
  transactions: FinancialTransaction[];
  referenceMonth: YearMonth;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  generatingCoverGoalIds: ReadonlySet<string>;
  generatingGuideGoalIds: ReadonlySet<string>;
  createGoal: (input: GoalInput, cover: CoverImageInput | null) => Promise<VisionGoal>;
  updateGoal: (id: string, input: GoalInput, cover: CoverChange) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;
  regenerateGoalGuide: (id: string) => Promise<void>;
  incrementGoalCount: (id: string, delta: number) => Promise<void>;
  shiftGoalDeadline: (id: string, deltaMonths: number) => Promise<void>;
  toggleGoalCompleted: (id: string) => Promise<void>;
  toggleChecklistItem: (goalId: string, itemId: string) => Promise<void>;
  addTransactions: (inputs: TransactionInput[]) => Promise<FinancialTransaction[]>;
  deleteTransaction: (id: string) => Promise<void>;
  distributeSurplus: (month: YearMonth, allocations: SurplusAllocation[]) => Promise<void>;
  loadDemoGoals: () => Promise<void>;
  removeDemoGoals: () => Promise<void>;
  reloadData: (options?: { resetImages?: boolean }) => Promise<void>;
}

const DataContext = createContext<DataContextValue | null>(null);
const DEMO_GOAL_IDS_KEY = 'horizonte27:demo-goal-ids';

function readDemoGoalIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DEMO_GOAL_IDS_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((id): id is string => typeof id === 'string'));
  } catch {
    return new Set();
  }
}

function writeDemoGoalIds(ids: Set<string>): void {
  try {
    if (ids.size === 0) {
      localStorage.removeItem(DEMO_GOAL_IDS_KEY);
    } else {
      localStorage.setItem(DEMO_GOAL_IDS_KEY, JSON.stringify(Array.from(ids)));
    }
  } catch {
    // Ignore storage write errors
  }
}

function newGoalUuid(): string {
  return crypto.randomUUID();
}

export function DataProvider({ children }: { children: ReactNode }) {
  const { user, session } = useAuth();
  const { notify } = useToast();
  const [goals, setGoals] = useState<VisionGoal[]>([]);
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [generatingCoverGoalIds, setGeneratingCoverGoalIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [generatingGuideGoalIds, setGeneratingGuideGoalIds] = useState<Set<string>>(
    () => new Set(),
  );
  const referenceMonth = useMemo(() => getPlanningReferenceMonth(), []);

  const reload = useCallback(async () => {
    if (!user) {
      setGoals([]);
      setTransactions([]);
      setError(null);
      setLoading(false);
      return;
    }

    const [nextGoals, nextTransactions] = await Promise.all([
      goalsService.list(),
      transactionsService.list(),
    ]);
    const demoIds = readDemoGoalIds();
    const activeIds = new Set(nextGoals.map((g) => g.id));
    let prunedDemo = false;
    for (const id of Array.from(demoIds)) {
      if (!activeIds.has(id)) {
        demoIds.delete(id);
        prunedDemo = true;
      }
    }
    if (prunedDemo) writeDemoGoalIds(demoIds);

    setGoals(
      nextGoals.map((goal) => (demoIds.has(goal.id) ? { ...goal, demo: true } : goal)),
    );
    setTransactions(nextTransactions);
    setLastSyncedAt(new Date().toISOString());
    setError(null);
  }, [user]);

  // Initial load + Realtime subscription + visibilitychange refetch
  useEffect(() => {
    if (!user) {
      setGoals([]);
      setTransactions([]);
      setSyncStatus('idle');
      setLoading(false);
      return;
    }

    setLoading(true);
    reload()
      .catch((err: unknown) => {
        setError(toFriendlyError(err, 'Não foi possível carregar seus dados no momento.'));
      })
      .finally(() => {
        setLoading(false);
      });

    const unsubscribe = subscribeToUserDataSync({
      userId: user.id,
      onChange: () => {
        void reload().catch(() => {
          // Keep current state if background refetch briefly fails
        });
      },
      onStatusChange: setSyncStatus,
    });

    return unsubscribe;
  }, [user, reload]);

  const reloadData = useCallback(
    async (options?: { resetImages?: boolean }) => {
      if (options?.resetImages) {
        clearSignedCoverUrlCache();
      }
      await reload();
    },
    [reload],
  );

  const autoGenerateCoverForGoal = useCallback(
    async (
      goalId: string,
      userId: string,
      accessToken: string,
      input: Pick<GoalInput, 'title' | 'category' | 'why'>,
    ) => {
      setGeneratingCoverGoalIds((prev) => {
        const next = new Set(prev);
        next.add(goalId);
        return next;
      });

      let uploadedPath: string | null = null;
      try {
        const generated = await coverGenerationService.generateCoverBlob({
          title: input.title,
          category: input.category,
          why: input.why,
          accessToken,
        });

        uploadedPath = await storageService.uploadCompressedCoverBlob(
          userId,
          goalId,
          generated.blob,
          generated.mimeType,
        );
        invalidateSignedCoverUrl(uploadedPath);

        await goalsService.update(goalId, {
          coverImagePath: uploadedPath,
        });
        await reload();
        notify(`Capa gerada automaticamente para "${input.title.trim()}".`);
      } catch (err) {
        if (uploadedPath) {
          void storageService.removeGoalCover(uploadedPath).catch(() => undefined);
        }
        console.warn('[Vision] Geração automática de capa em segundo plano não concluída:', err);
      } finally {
        setGeneratingCoverGoalIds((prev) => {
          if (!prev.has(goalId)) return prev;
          const next = new Set(prev);
          next.delete(goalId);
          return next;
        });
      }
    },
    [reload, notify],
  );

  const autoGenerateGuideForGoal = useCallback(
    async (
      goalId: string,
      accessToken: string,
      input: Pick<GoalInput, 'title' | 'category' | 'goalType' | 'targetCount' | 'unitLabel' | 'targetCents'>,
    ) => {
      setGeneratingGuideGoalIds((prev) => {
        const next = new Set(prev);
        next.add(goalId);
        return next;
      });

      try {
        const generated = await goalGuideService.generateGuide({
          title: input.title,
          category: input.category,
          goalType: input.goalType,
          targetCount: input.targetCount,
          unitLabel: input.unitLabel,
          targetCents: input.targetCents,
          accessToken,
        });
        await goalsService.update(goalId, {
          referenceHtml: generated.html,
        });
        await reload();
      } catch (err) {
        console.warn('[Vision] Geração automática de referência HTML em segundo plano não concluída:', err);
      } finally {
        setGeneratingGuideGoalIds((prev) => {
          if (!prev.has(goalId)) return prev;
          const next = new Set(prev);
          next.delete(goalId);
          return next;
        });
      }
    },
    [reload],
  );

  const regenerateGoalGuide = useCallback(
    async (id: string) => {
      if (!session?.access_token) {
        throw new Error('Sessão indisponível para gerar a referência com IA.');
      }
      const existing = goals.find((g) => g.id === id);
      if (!existing) {
        throw new Error('Meta não encontrada.');
      }

      setGeneratingGuideGoalIds((prev) => {
        const next = new Set(prev);
        next.add(id);
        return next;
      });

      try {
        const generated = await goalGuideService.generateGuide({
          title: existing.title,
          category: existing.category,
          goalType: resolveGoalType(existing),
          targetCount: existing.targetCount,
          unitLabel: existing.unitLabel,
          targetCents: existing.targetCents,
          accessToken: session.access_token,
        });
        await goalsService.update(id, {
          referenceHtml: generated.html,
        });
        await reload();
      } finally {
        setGeneratingGuideGoalIds((prev) => {
          if (!prev.has(id)) return prev;
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      }
    },
    [goals, session?.access_token, reload],
  );

  const createGoal = useCallback(
    async (input: GoalInput, cover: CoverImageInput | null) => {
      if (!user) {
        throw new Error('Sessão expirada. Faça login novamente.');
      }

      const id = newGoalUuid();
      let coverImagePath: string | null = null;

      if (cover) {
        coverImagePath = await storageService.uploadCompressedCoverBlob(
          user.id,
          id,
          cover.blob,
          cover.mimeType,
        );
      }

      try {
        const isFinancial = input.goalType === 'financeiro';
        const created = await goalsService.create({
          id,
          userId: user.id,
          title: input.title,
          goalType: input.goalType,
          category: input.category,
          targetCents: isFinancial ? input.targetCents : 0,
          currentCents: isFinancial ? input.currentCents : 0,
          targetCount: Math.max(1, Math.trunc(input.targetCount || 1)),
          currentCount: Math.max(0, Math.trunc(input.currentCount || 0)),
          unitLabel: input.unitLabel?.trim() || null,
          completedAt: input.completedAt ?? null,
          checklistItems: input.checklistItems ?? [],
          targetDate: input.targetDate,
          coverImagePath,
          motivationNote: input.why ?? null,
        });
        await reload();

        // Automatic Cloudflare Workers AI cover + personalized HTML reference in parallel
        if (session?.access_token) {
          if (!cover) {
            void autoGenerateCoverForGoal(created.id, user.id, session.access_token, {
              title: input.title,
              category: input.category,
              why: input.why,
            });
          }
          void autoGenerateGuideForGoal(created.id, session.access_token, {
            title: input.title,
            category: input.category,
            goalType: input.goalType,
            targetCount: input.targetCount,
            unitLabel: input.unitLabel,
            targetCents: input.targetCents,
          });
        }

        return created;
      } catch (err) {
        if (coverImagePath) {
          void storageService.removeGoalCover(coverImagePath).catch(() => undefined);
        }
        throw err;
      }
    },
    [user, session?.access_token, reload, autoGenerateCoverForGoal, autoGenerateGuideForGoal],
  );

  const updateGoal = useCallback(
    async (id: string, input: GoalInput, cover: CoverChange) => {
      if (!user) {
        throw new Error('Sessão expirada. Faça login novamente.');
      }

      const existing = goals.find((g) => g.id === id);
      let nextCoverPath: string | null | undefined = undefined;

      if (cover.kind === 'replace') {
        nextCoverPath = await storageService.uploadCompressedCoverBlob(
          user.id,
          id,
          cover.image.blob,
          cover.image.mimeType,
        );
        invalidateSignedCoverUrl(nextCoverPath);
      } else if (cover.kind === 'remove') {
        if (existing?.imageId) {
          await storageService.removeGoalCover(existing.imageId).catch(() => undefined);
        }
        nextCoverPath = null;
      }

      const isFinancial = input.goalType === 'financeiro';
      const targetCents = isFinancial ? input.targetCents : 0;

      await goalsService.update(id, {
        title: input.title,
        goalType: input.goalType,
        category: input.category,
        targetCents,
        targetCount: Math.max(1, Math.trunc(input.targetCount || 1)),
        currentCount: Math.max(0, Math.trunc(input.currentCount || 0)),
        unitLabel: input.unitLabel?.trim() || null,
        completedAt: input.completedAt ?? null,
        checklistItems: input.checklistItems ?? [],
        targetDate: input.targetDate,
        coverImagePath: nextCoverPath,
        motivationNote: input.why ?? null,
      });

      await reload();
    },
    [user, goals, reload],
  );

  const deleteGoal = useCallback(
    async (id: string) => {
      const existing = goals.find((g) => g.id === id);
      await goalsService.remove(id);
      if (existing?.imageId) {
        void storageService.removeGoalCover(existing.imageId).catch(() => undefined);
      }
      await reload();
    },
    [goals, reload],
  );

  const incrementGoalCount = useCallback(
    async (id: string, delta: number) => {
      const existing = goals.find((g) => g.id === id);
      if (!existing || resolveGoalType(existing) !== 'contador') return;

      const prevGoals = goals;
      const targetCount = Math.max(1, Math.trunc(existing.targetCount || 1));
      const nextCount = Math.max(0, Math.trunc(existing.currentCount || 0) + Math.trunc(delta));
      const nextCompletedAt =
        nextCount >= targetCount ? (existing.completedAt ?? new Date().toISOString()) : null;

      // Optimistic update
      setGoals((current) =>
        current.map((goal) =>
          goal.id === id
            ? {
                ...goal,
                currentCount: nextCount,
                completedAt: nextCompletedAt ?? undefined,
              }
            : goal,
        ),
      );

      try {
        await goalsService.update(id, {
          currentCount: nextCount,
          completedAt: nextCompletedAt,
        });
        await reload();
      } catch (err) {
        setGoals(prevGoals);
        throw err;
      }
    },
    [goals, reload],
  );

  const shiftGoalDeadline = useCallback(
    async (id: string, deltaMonths: number) => {
      const step = Math.trunc(deltaMonths);
      if (!Number.isFinite(deltaMonths) || step === 0) return;

      const existing = goals.find((g) => g.id === id);
      if (!existing) return;

      const prevGoals = goals;
      const nextTargetDate = addMonths(existing.targetDate, step);

      setGoals((current) =>
        current.map((goal) =>
          goal.id === id
            ? {
                ...goal,
                targetDate: nextTargetDate,
              }
            : goal,
        ),
      );

      try {
        await goalsService.update(id, {
          targetDate: nextTargetDate,
        });
        await reload();
      } catch (err) {
        setGoals(prevGoals);
        throw err;
      }
    },
    [goals, reload],
  );

  const toggleGoalCompleted = useCallback(
    async (id: string) => {
      const existing = goals.find((g) => g.id === id);
      if (!existing) return;

      const type = resolveGoalType(existing);
      const completedByProgress =
        (type === 'financeiro' &&
          existing.targetCents > 0 &&
          existing.currentCents >= existing.targetCents) ||
        (type === 'contador' &&
          (existing.currentCount ?? 0) >= Math.max(1, existing.targetCount ?? 1));

      if (completedByProgress && !existing.completedAt) {
        return;
      }

      const prevGoals = goals;
      const nowIso = new Date().toISOString();
      const currentlyCompleted = isGoalCompleted(existing);

      let nextChecklist = existing.checklistItems;
      let nextCompletedAt: string | null;

      if (type === 'marco' && existing.checklistItems.length > 0) {
        const shouldComplete = !currentlyCompleted;
        nextChecklist = existing.checklistItems.map((item) => ({
          ...item,
          done: shouldComplete,
        }));
        nextCompletedAt = shouldComplete ? nowIso : null;
      } else {
        nextCompletedAt = currentlyCompleted ? null : nowIso;
      }

      setGoals((current) =>
        current.map((goal) =>
          goal.id === id
            ? {
                ...goal,
                checklistItems: nextChecklist,
                completedAt: nextCompletedAt ?? undefined,
              }
            : goal,
        ),
      );

      try {
        await goalsService.update(id, {
          checklistItems: nextChecklist,
          completedAt: nextCompletedAt,
        });
        await reload();
      } catch (err) {
        setGoals(prevGoals);
        throw err;
      }
    },
    [goals, reload],
  );

  const toggleChecklistItem = useCallback(
    async (goalId: string, itemId: string) => {
      const existing = goals.find((g) => g.id === goalId);
      if (!existing || resolveGoalType(existing) !== 'marco') return;

      const prevGoals = goals;
      const nextChecklist = existing.checklistItems.map((item) =>
        item.id === itemId ? { ...item, done: !item.done } : item,
      );
      const allDone = nextChecklist.length > 0 && nextChecklist.every((item) => item.done);
      const nextCompletedAt = allDone
        ? (existing.completedAt ?? new Date().toISOString())
        : null;

      setGoals((current) =>
        current.map((goal) =>
          goal.id === goalId
            ? {
                ...goal,
                checklistItems: nextChecklist,
                completedAt: nextCompletedAt ?? undefined,
              }
            : goal,
        ),
      );

      try {
        await goalsService.update(goalId, {
          checklistItems: nextChecklist,
          completedAt: nextCompletedAt,
        });
        await reload();
      } catch (err) {
        setGoals(prevGoals);
        throw err;
      }
    },
    [goals, reload],
  );

  const addTransactions = useCallback(
    async (inputs: TransactionInput[]) => {
      if (inputs.length === 0) return [];
      for (const input of inputs) {
        if (!isISODate(input.date)) {
          throw new Error('Data inválida para o lançamento.');
        }
      }

      const prevGoals = goals;
      const prevTransactions = transactions;
      const nowIso = new Date().toISOString();

      // Optimistic UI update for immediate feedback
      const optimisticTxs: FinancialTransaction[] = inputs.map((input, idx) => ({
        id: `temp-${nowIso}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
        type: input.type,
        amountCents: input.amountCents,
        date: input.date,
        month: input.date.slice(0, 7) as YearMonth,
        description: input.description,
        category: input.category,
        goalId: input.type === 'aporte_meta' ? input.goalId : undefined,
        recurring: input.recurring,
        notes: input.notes,
        createdAt: nowIso,
        updatedAt: nowIso,
      }));

      const goalDeltas = new Map<string, number>();
      for (const tx of optimisticTxs) {
        if (tx.type === 'aporte_meta' && tx.goalId) {
          goalDeltas.set(tx.goalId, (goalDeltas.get(tx.goalId) ?? 0) + tx.amountCents);
        }
      }

      setTransactions((current) => [...current, ...optimisticTxs]);
      if (goalDeltas.size > 0) {
        setGoals((current) =>
          current.map((goal) => {
            const delta = goalDeltas.get(goal.id);
            return delta
              ? { ...goal, currentCents: goal.currentCents + delta }
              : goal;
          }),
        );
      }

      try {
        const created: FinancialTransaction[] = [];
        for (const input of inputs) {
          const tx = await transactionsService.createAtomic({
            type: input.type,
            amountCents: input.amountCents,
            date: input.date,
            description: input.description,
            category: input.category,
            goalId: input.type === 'aporte_meta' ? (input.goalId ?? null) : null,
          });
          created.push(tx);
        }
        await reload();
        return created;
      } catch (err) {
        setGoals(prevGoals);
        setTransactions(prevTransactions);
        throw err;
      }
    },
    [goals, transactions, reload],
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      const prevGoals = goals;
      const prevTransactions = transactions;
      const target = transactions.find((t) => t.id === id);

      // Optimistic removal and goal balance adjustment
      setTransactions((current) => current.filter((t) => t.id !== id));
      if (target?.type === 'aporte_meta' && target.goalId) {
        setGoals((current) =>
          current.map((goal) =>
            goal.id === target.goalId
              ? { ...goal, currentCents: Math.max(0, goal.currentCents - target.amountCents) }
              : goal,
          ),
        );
      }

      try {
        await transactionsService.removeAtomic(id);
        await reload();
      } catch (err) {
        setGoals(prevGoals);
        setTransactions(prevTransactions);
        throw err;
      }
    },
    [goals, transactions, reload],
  );

  const distributeSurplus = useCallback(
    async (month: YearMonth, allocations: SurplusAllocation[]) => {
      const monetaryIds = new Set(goals.filter(isMonetaryGoal).map((g) => g.id));
      const valid = allocations.filter(
        (a) => a.amountCents > 0 && monetaryIds.has(a.goalId),
      );
      if (valid.length === 0) return;
      const date = closingDateForMonth(month);
      const titles = new Map(goals.map((g) => [g.id, g.title]));

      await addTransactions(
        valid.map((allocation) => ({
          type: 'aporte_meta' as const,
          amountCents: allocation.amountCents,
          date,
          description: `Distribuição de sobra · ${titles.get(allocation.goalId) ?? 'Meta'}`,
          category: 'aporte',
          goalId: allocation.goalId,
          recurring: false,
        })),
      );
    },
    [addTransactions, goals],
  );

  const loadDemoGoals = useCallback(async () => {
    if (!user) return;
    const seeds = buildDemoGoals(referenceMonth, 0, new Date().toISOString());
    const demoIds = readDemoGoalIds();
    for (const seed of seeds) {
      const id = newGoalUuid();
      await goalsService.create({
        id,
        userId: user.id,
        title: seed.title,
        category: seed.category,
        targetCents: seed.targetCents,
        currentCents: 0,
        targetDate: seed.targetDate,
        motivationNote: seed.why ?? null,
      });
      demoIds.add(id);
    }
    writeDemoGoalIds(demoIds);
    await reload();
  }, [user, referenceMonth, reload]);

  const removeDemoGoals = useCallback(async () => {
    const demoIds = readDemoGoalIds();
    const toRemove = goals.filter((g) => g.demo || demoIds.has(g.id));
    for (const goal of toRemove) {
      await goalsService.remove(goal.id);
      if (goal.imageId) {
        void storageService.removeGoalCover(goal.imageId).catch(() => undefined);
      }
      demoIds.delete(goal.id);
    }
    writeDemoGoalIds(demoIds);
    await reload();
  }, [goals, reload]);

  const value = useMemo<DataContextValue>(
    () => ({
      loading,
      error,
      goals,
      transactions,
      referenceMonth,
      syncStatus,
      lastSyncedAt,
      generatingCoverGoalIds,
      generatingGuideGoalIds,
      createGoal,
      updateGoal,
      deleteGoal,
      regenerateGoalGuide,
      incrementGoalCount,
      shiftGoalDeadline,
      toggleGoalCompleted,
      toggleChecklistItem,
      addTransactions,
      deleteTransaction,
      distributeSurplus,
      loadDemoGoals,
      removeDemoGoals,
      reloadData,
    }),
    [
      loading,
      error,
      goals,
      transactions,
      referenceMonth,
      syncStatus,
      lastSyncedAt,
      generatingCoverGoalIds,
      generatingGuideGoalIds,
      createGoal,
      updateGoal,
      deleteGoal,
      regenerateGoalGuide,
      incrementGoalCount,
      shiftGoalDeadline,
      toggleGoalCompleted,
      toggleChecklistItem,
      addTransactions,
      deleteTransaction,
      distributeSurplus,
      loadDemoGoals,
      removeDemoGoals,
      reloadData,
    ],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) {
    throw new Error('useData deve ser utilizado dentro de DataProvider.');
  }
  return ctx;
}
