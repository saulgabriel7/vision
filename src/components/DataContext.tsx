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
  GoalPriority,
  StoredImageMimeType,
  TransactionType,
  VisionGoal,
  YearMonth,
} from '../types';
import {
  buildDemoGoals,
  closingDateForMonth,
  getPlanningReferenceMonth,
  isISODate,
} from '../utils';
import { useAuth } from './AuthContext';
import { useToast } from './Toast';

export interface GoalInput {
  title: string;
  subtitle?: string;
  category: GoalCategory;
  targetCents: Cents;
  currentCents: Cents;
  targetDate: YearMonth;
  plannedMonthlyCents?: Cents;
  priority: GoalPriority;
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
  createGoal: (input: GoalInput, cover: CoverImageInput | null) => Promise<VisionGoal>;
  updateGoal: (id: string, input: GoalInput, cover: CoverChange) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;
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
        setError(err instanceof Error ? err.message : 'Falha ao carregar dados do Supabase.');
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
        const detail =
          err instanceof Error ? err.message : 'Falha na geração automática da capa.';
        notify(`Meta salva sem capa automática: ${detail}`, 'danger');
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
        const created = await goalsService.create({
          id,
          userId: user.id,
          title: input.title,
          category: input.category,
          priority: input.priority,
          targetCents: input.targetCents,
          currentCents: input.currentCents,
          targetDate: input.targetDate,
          coverImagePath,
          motivationNote: input.why ?? null,
        });
        await reload();

        // Automatic Cloudflare Workers AI cover generation when created without manual cover
        if (!cover && session?.access_token) {
          void autoGenerateCoverForGoal(created.id, user.id, session.access_token, {
            title: input.title,
            category: input.category,
            why: input.why,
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
    [user, session?.access_token, reload, autoGenerateCoverForGoal],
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

      await goalsService.update(id, {
        title: input.title,
        category: input.category,
        priority: input.priority,
        targetCents: input.targetCents,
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
      const valid = allocations.filter((a) => a.amountCents > 0);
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
        priority: seed.priority,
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
      createGoal,
      updateGoal,
      deleteGoal,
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
      createGoal,
      updateGoal,
      deleteGoal,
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
