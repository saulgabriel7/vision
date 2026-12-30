/**
 * Vision — IndexedDB Repositories
 * Author: saulgabriel
 */

import type {
  FinancialTransaction,
  GoalChecklistItem,
  GoalType,
  StoredImageRecord,
  TransactionType,
  VisionGoal,
  YearMonth,
} from '../types';
import { createId } from '../utils/ids';
import { STORE_NAMES, requestToPromise, withStore } from './database';
import { compressImageToWebP, type ImageCompressionOptions } from './imageCompression';

const LEGACY_TRANSACTION_TYPES: Record<string, TransactionType> = {
  income: 'entrada',
  expense: 'saida_variavel',
  contribution: 'aporte_meta',
};

/** Maps Phase 1 transaction kinds (income/expense/contribution) to the current model. */
export function normalizeTransaction(raw: FinancialTransaction): FinancialTransaction {
  const mapped = LEGACY_TRANSACTION_TYPES[raw.type as string];
  return mapped ? { ...raw, type: mapped } : raw;
}

/** Ensures legacy goals/snapshots always default cleanly to `goalType: 'financeiro'`. */
export function normalizeGoal(raw: Partial<VisionGoal> & Pick<VisionGoal, 'id' | 'title'>): VisionGoal {
  const goalType: GoalType =
    raw.goalType === 'contador' || raw.goalType === 'marco' || raw.goalType === 'financeiro'
      ? raw.goalType
      : 'financeiro';
  const targetCount =
    typeof raw.targetCount === 'number' && Number.isFinite(raw.targetCount) && raw.targetCount >= 1
      ? Math.trunc(raw.targetCount)
      : 1;
  const currentCount =
    typeof raw.currentCount === 'number' && Number.isFinite(raw.currentCount) && raw.currentCount >= 0
      ? Math.trunc(raw.currentCount)
      : 0;
  const checklistItems: GoalChecklistItem[] = Array.isArray(raw.checklistItems)
    ? raw.checklistItems.filter(
        (item): item is GoalChecklistItem =>
          typeof item === 'object' &&
          item !== null &&
          typeof item.id === 'string' &&
          typeof item.label === 'string' &&
          typeof item.done === 'boolean',
      )
    : [];

  return {
    ...(raw as VisionGoal),
    goalType,
    targetCount,
    currentCount,
    checklistItems,
  };
}

export const goalsRepo = {
  async getAll(): Promise<VisionGoal[]> {
    const goals = await withStore<VisionGoal[]>(STORE_NAMES.goals, 'readonly', (store) =>
      requestToPromise<VisionGoal[]>(store.getAll()),
    );
    return goals.map(normalizeGoal).sort((a, b) => a.order - b.order);
  },

  async getById(id: string): Promise<VisionGoal | undefined> {
    const goal = await withStore<VisionGoal | undefined>(STORE_NAMES.goals, 'readonly', (store) =>
      requestToPromise<VisionGoal | undefined>(store.get(id)),
    );
    return goal ? normalizeGoal(goal) : undefined;
  },

  async put(goal: VisionGoal): Promise<VisionGoal> {
    if (!Number.isInteger(goal.targetCents) || !Number.isInteger(goal.currentCents)) {
      throw new Error('Valores financeiros da meta devem ser inteiros em centavos.');
    }
    await withStore(STORE_NAMES.goals, 'readwrite', (store) =>
      requestToPromise(store.put(goal)),
    );
    return goal;
  },

  async delete(id: string): Promise<void> {
    await withStore(STORE_NAMES.goals, 'readwrite', (store) =>
      requestToPromise(store.delete(id)),
    );
  },

  async clear(): Promise<void> {
    await withStore(STORE_NAMES.goals, 'readwrite', (store) =>
      requestToPromise(store.clear()),
    );
  },
};

export const transactionsRepo = {
  async getAll(): Promise<FinancialTransaction[]> {
    const items = await withStore<FinancialTransaction[]>(
      STORE_NAMES.transactions,
      'readonly',
      (store) => requestToPromise<FinancialTransaction[]>(store.getAll()),
    );
    return items.map(normalizeTransaction).sort((a, b) => b.date.localeCompare(a.date));
  },

  async getByMonth(month: YearMonth): Promise<FinancialTransaction[]> {
    const items = await withStore<FinancialTransaction[]>(
      STORE_NAMES.transactions,
      'readonly',
      (store) =>
        requestToPromise<FinancialTransaction[]>(store.index('by-month').getAll(month)),
    );
    return items.map(normalizeTransaction).sort((a, b) => b.date.localeCompare(a.date));
  },

  async getByGoalId(goalId: string): Promise<FinancialTransaction[]> {
    const items = await withStore<FinancialTransaction[]>(
      STORE_NAMES.transactions,
      'readonly',
      (store) =>
        requestToPromise<FinancialTransaction[]>(store.index('by-goalId').getAll(goalId)),
    );
    return items.map(normalizeTransaction).sort((a, b) => b.date.localeCompare(a.date));
  },

  async put(transaction: FinancialTransaction): Promise<FinancialTransaction> {
    if (!Number.isInteger(transaction.amountCents) || transaction.amountCents <= 0) {
      throw new Error('O valor da transação deve ser um inteiro positivo em centavos.');
    }
    await withStore(STORE_NAMES.transactions, 'readwrite', (store) =>
      requestToPromise(store.put(transaction)),
    );
    return transaction;
  },

  async delete(id: string): Promise<void> {
    await withStore(STORE_NAMES.transactions, 'readwrite', (store) =>
      requestToPromise(store.delete(id)),
    );
  },

  async clear(): Promise<void> {
    await withStore(STORE_NAMES.transactions, 'readwrite', (store) =>
      requestToPromise(store.clear()),
    );
  },
};

export const imagesRepo = {
  async getAll(): Promise<StoredImageRecord[]> {
    return withStore<StoredImageRecord[]>(STORE_NAMES.images, 'readonly', (store) =>
      requestToPromise<StoredImageRecord[]>(store.getAll()),
    );
  },

  async getById(id: string): Promise<StoredImageRecord | undefined> {
    return withStore<StoredImageRecord | undefined>(STORE_NAMES.images, 'readonly', (store) =>
      requestToPromise<StoredImageRecord | undefined>(store.get(id)),
    );
  },

  /**
   * Compresses any image file/blob to a lightweight 4:3 WebP
   * and persists it in the local IndexedDB `images` store.
   */
  async saveCompressed(
    file: File | Blob,
    options?: ImageCompressionOptions & { id?: string },
  ): Promise<StoredImageRecord> {
    const compressed = await compressImageToWebP(file, options);
    const now = new Date().toISOString();
    const record: StoredImageRecord = {
      id: options?.id ?? createId('img'),
      blob: compressed.blob,
      mimeType: compressed.mimeType,
      width: compressed.width,
      height: compressed.height,
      sizeBytes: compressed.sizeBytes,
      originalName: file instanceof File ? file.name : undefined,
      createdAt: now,
      updatedAt: now,
    };

    await withStore(STORE_NAMES.images, 'readwrite', (store) =>
      requestToPromise(store.put(record)),
    );
    return record;
  },

  async putRaw(record: StoredImageRecord): Promise<StoredImageRecord> {
    await withStore(STORE_NAMES.images, 'readwrite', (store) =>
      requestToPromise(store.put(record)),
    );
    return record;
  },

  async delete(id: string): Promise<void> {
    await withStore(STORE_NAMES.images, 'readwrite', (store) =>
      requestToPromise(store.delete(id)),
    );
  },

  async clear(): Promise<void> {
    await withStore(STORE_NAMES.images, 'readwrite', (store) =>
      requestToPromise(store.clear()),
    );
  },
};
