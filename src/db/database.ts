/**
 * Vision — IndexedDB Core Connection Layer
 * Author: saulgabriel
 *
 * 100% local persistence using native IndexedDB with stores:
 * - goals
 * - transactions
 * - images
 */

import type {
  DatabaseStats,
  FinancialTransaction,
  StoredImageRecord,
  VisionGoal,
} from '../types';

export const DB_NAME = 'horizonte-27-db';
export const DB_VERSION = 1;

export const STORE_NAMES = {
  goals: 'goals',
  transactions: 'transactions',
  images: 'images',
} as const;

export type StoreName = (typeof STORE_NAMES)[keyof typeof STORE_NAMES];

const ALL_STORES: StoreName[] = [
  STORE_NAMES.goals,
  STORE_NAMES.transactions,
  STORE_NAMES.images,
];

let dbPromise: Promise<IDBDatabase> | null = null;

function ensureIndexedDBAvailable(): IDBFactory {
  if (typeof indexedDB === 'undefined') {
    throw new Error('IndexedDB não está disponível neste ambiente.');
  }
  return indexedDB;
}

/** Opens (and upgrades if needed) the Vision local IndexedDB database. */
export function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const idb = ensureIndexedDBAvailable();
    const request = idb.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORE_NAMES.goals)) {
        const goalsStore = db.createObjectStore(STORE_NAMES.goals, { keyPath: 'id' });
        goalsStore.createIndex('by-targetDate', 'targetDate', { unique: false });
        goalsStore.createIndex('by-order', 'order', { unique: false });
        goalsStore.createIndex('by-category', 'category', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_NAMES.transactions)) {
        const txStore = db.createObjectStore(STORE_NAMES.transactions, { keyPath: 'id' });
        txStore.createIndex('by-month', 'month', { unique: false });
        txStore.createIndex('by-date', 'date', { unique: false });
        txStore.createIndex('by-goalId', 'goalId', { unique: false });
        txStore.createIndex('by-type', 'type', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_NAMES.images)) {
        const imgStore = db.createObjectStore(STORE_NAMES.images, { keyPath: 'id' });
        imgStore.createIndex('by-createdAt', 'createdAt', { unique: false });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Falha ao abrir o banco IndexedDB.'));
    };

    request.onblocked = () => {
      dbPromise = null;
      reject(new Error('Abertura do IndexedDB bloqueada por outra aba ativa.'));
    };
  });

  return dbPromise;
}

/** Wraps a single IDBRequest into a typed Promise. */
export function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Erro durante operação no IndexedDB.'));
  });
}

/**
 * Waits for an IDBTransaction to finish committing.
 * Attach it right after creating the transaction so completion is never missed.
 */
export function transactionDone(tx: IDBTransaction): Promise<void> {
  const done = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error('Erro ao concluir transação no IndexedDB.'));
    tx.onabort = () =>
      reject(tx.error ?? new Error('Transação no IndexedDB foi abortada.'));
  });
  // Avoid unhandled rejection noise; callers still await and receive the error
  done.catch(() => undefined);
  return done;
}

/** Executes an operation against a single object store and waits for commit. */
export async function withStore<T>(
  storeName: StoreName,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => Promise<T>,
): Promise<T> {
  const db = await openDatabase();
  const tx = db.transaction(storeName, mode);
  const done = transactionDone(tx);
  const result = await executor(tx.objectStore(storeName));
  await done;
  return result;
}

export interface BatchOperations {
  putGoals?: readonly VisionGoal[];
  deleteGoalIds?: readonly string[];
  putTransactions?: readonly FinancialTransaction[];
  deleteTransactionIds?: readonly string[];
  putImages?: readonly StoredImageRecord[];
  deleteImageIds?: readonly string[];
}

/**
 * Applies goal, transaction and image writes in one atomic readwrite transaction.
 * Either every operation commits or none does.
 */
export async function commitBatch(ops: BatchOperations): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(ALL_STORES, 'readwrite');
  const done = transactionDone(tx);

  const goals = tx.objectStore(STORE_NAMES.goals);
  const transactions = tx.objectStore(STORE_NAMES.transactions);
  const images = tx.objectStore(STORE_NAMES.images);

  try {
    ops.deleteGoalIds?.forEach((id) => goals.delete(id));
    ops.putGoals?.forEach((goal) => goals.put(goal));
    ops.deleteTransactionIds?.forEach((id) => transactions.delete(id));
    ops.putTransactions?.forEach((item) => transactions.put(item));
    ops.deleteImageIds?.forEach((id) => images.delete(id));
    ops.putImages?.forEach((image) => images.put(image));
  } catch (err) {
    tx.abort();
    throw err;
  }

  await done;
}

/** Returns record counts and image footprint across all local stores. */
export async function getDatabaseStats(): Promise<DatabaseStats> {
  const db = await openDatabase();
  const tx = db.transaction(ALL_STORES, 'readonly');
  const done = transactionDone(tx);

  const [goalsCount, transactionsCount, images] = await Promise.all([
    requestToPromise(tx.objectStore(STORE_NAMES.goals).count()),
    requestToPromise(tx.objectStore(STORE_NAMES.transactions).count()),
    requestToPromise<StoredImageRecord[]>(tx.objectStore(STORE_NAMES.images).getAll()),
  ]);

  await done;

  const totalImageBytes = images.reduce(
    (sum, img) => sum + (img.sizeBytes || img.blob.size),
    0,
  );

  return {
    goalsCount,
    transactionsCount,
    imagesCount: images.length,
    totalImageBytes,
  };
}
