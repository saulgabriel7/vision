/**
 * Vision — Snapshot Export, Validation & Merge (schemaVersion: 1)
 * Author: saulgabriel
 */

import {
  SNAPSHOT_SCHEMA_VERSION,
  type FinancialTransaction,
  type SerializedImageRecord,
  type StoredImageMimeType,
  type StoredImageRecord,
  type VisionBoardSnapshot,
  type VisionGoal,
} from '../types';
import {
  STORE_NAMES,
  openDatabase,
  requestToPromise,
  transactionDone,
} from './database';
import { normalizeGoal, normalizeTransaction } from './repositories';

export const SNAPSHOT_FILENAME = 'vision-snapshot.json';

export type SnapshotValidationResult =
  | { valid: true; snapshot: VisionBoardSnapshot }
  | { valid: false; error: string };

export interface EntityMergeDiff {
  incomingCount: number;
  currentCount: number;
  toAdd: number;
  toUpdate: number;
  keptCurrent: number;
  unchanged: number;
}

export interface SnapshotComparison {
  exportedAt: string;
  deviceLabel: string;
  includesImages: boolean;
  goals: EntityMergeDiff;
  transactions: EntityMergeDiff;
  images: EntityMergeDiff;
}

export interface SnapshotMergeResult {
  goalsAdded: number;
  goalsUpdated: number;
  transactionsAdded: number;
  transactionsUpdated: number;
  imagesAdded: number;
  imagesUpdated: number;
  keptLocal: number;
}

/* ==========================================================================
   Device & Image serialization helpers
   ========================================================================== */

export function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') {
    return 'Navegador';
  }
  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const maxTouchPoints = navigator.maxTouchPoints ?? 0;

  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua) || (/Mac/i.test(platform) && maxTouchPoints > 1)) {
    return 'iPad';
  }
  if (/Mac/i.test(platform) || /Macintosh/i.test(ua)) return 'Mac';
  if (/Android/i.test(ua)) return 'Android';
  if (/Win/i.test(platform)) return 'Windows';
  if (/Linux/i.test(platform)) return 'Linux';
  return 'Navegador';
}

async function blobToDataUrl(blob: Blob, fallbackMime: StoredImageMimeType): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const parts: string[] = [];

  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }

  const mime = blob.type || fallbackMime;
  return `data:${mime};base64,${btoa(parts.join(''))}`;
}

function parseDataUrlOrBase64(img: SerializedImageRecord): {
  base64: string;
  mimeType: StoredImageMimeType;
} {
  if (typeof img.dataUrl === 'string' && img.dataUrl.startsWith('data:')) {
    const commaIdx = img.dataUrl.indexOf(',');
    if (commaIdx > 0) {
      const header = img.dataUrl.slice(5, commaIdx);
      const mimePart = header.split(';')[0] as StoredImageMimeType;
      const mimeType: StoredImageMimeType =
        mimePart === 'image/webp' || mimePart === 'image/jpeg' || mimePart === 'image/png'
          ? mimePart
          : img.mimeType;
      return { base64: img.dataUrl.slice(commaIdx + 1), mimeType };
    }
  }
  return { base64: img.dataBase64 ?? '', mimeType: img.mimeType };
}

function hydrateImageRecord(img: SerializedImageRecord): StoredImageRecord {
  const { base64, mimeType } = parseDataUrlOrBase64(img);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return {
    id: img.id,
    blob,
    mimeType,
    width: img.width,
    height: img.height,
    sizeBytes: blob.size,
    originalName: img.originalName,
    createdAt: img.createdAt,
    updatedAt: img.updatedAt,
  };
}

/* ==========================================================================
   Validation & Comparison
   ========================================================================== */

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isTimestamp(value: unknown): number {
  if (typeof value !== 'string') return 0;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
}

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const ALLOWED_IMAGE_MIME_TYPES = new Set<string>([
  'image/webp',
  'image/jpeg',
  'image/png',
]);
const SAFE_DATA_URL_RE = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/;

function isSafeNonNegativeCents(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= Number.MAX_SAFE_INTEGER
  );
}

function isSafePositiveCents(value: unknown): value is number {
  return isSafeNonNegativeCents(value) && value > 0;
}

function hasDangerousKeys(value: unknown, depth = 0): boolean {
  if (depth > 8 || typeof value !== 'object' || value === null) {
    return false;
  }
  if (Array.isArray(value)) {
    return value.some((item) => hasDangerousKeys(item, depth + 1));
  }
  for (const key of Object.keys(value)) {
    if (DANGEROUS_KEYS.has(key)) {
      return true;
    }
    if (hasDangerousKeys((value as Record<string, unknown>)[key], depth + 1)) {
      return true;
    }
  }
  return false;
}

export function validateSnapshot(value: unknown): SnapshotValidationResult {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {
      valid: false,
      error: 'O arquivo não contém um objeto JSON válido.',
    };
  }

  if (hasDangerousKeys(value)) {
    return {
      valid: false,
      error: 'O arquivo contém chaves não permitidas por segurança.',
    };
  }

  const candidate = value as Partial<VisionBoardSnapshot>;

  if (candidate.schemaVersion !== SNAPSHOT_SCHEMA_VERSION) {
    return {
      valid: false,
      error: `Versão de schema incompatível (recebido: ${String(candidate.schemaVersion ?? 'ausente')}, esperado: ${SNAPSHOT_SCHEMA_VERSION}).`,
    };
  }

  if (!Array.isArray(candidate.goals)) {
    return { valid: false, error: 'Lista de metas ("goals") ausente ou inválida.' };
  }

  if (!Array.isArray(candidate.transactions)) {
    return { valid: false, error: 'Lista de lançamentos ("transactions") ausente ou inválida.' };
  }

  if (!Array.isArray(candidate.images)) {
    return { valid: false, error: 'Lista de imagens ("images") ausente ou inválida.' };
  }

  for (const g of candidate.goals) {
    if (
      typeof g !== 'object' ||
      g === null ||
      !isNonEmptyString(g.id) ||
      typeof g.title !== 'string' ||
      !isSafeNonNegativeCents(g.targetCents) ||
      !isSafeNonNegativeCents(g.currentCents)
    ) {
      return {
        valid: false,
        error: 'Uma ou mais metas possuem campos obrigatórios inválidos ou valores fora de centavos inteiros seguros.',
      };
    }
  }

  for (const t of candidate.transactions) {
    if (
      typeof t !== 'object' ||
      t === null ||
      !isNonEmptyString(t.id) ||
      !isSafePositiveCents(t.amountCents)
    ) {
      return {
        valid: false,
        error: 'Um ou mais lançamentos possuem campos obrigatórios inválidos ou valores fora de centavos inteiros seguros.',
      };
    }
  }

  for (const img of candidate.images) {
    const validMime =
      typeof img?.mimeType === 'string' && ALLOWED_IMAGE_MIME_TYPES.has(img.mimeType);
    const hasSafeDataUrl =
      typeof img?.dataUrl === 'string' && SAFE_DATA_URL_RE.test(img.dataUrl);
    const hasSafeBase64 =
      typeof img?.dataBase64 === 'string' &&
      img.dataBase64.length > 0 &&
      /^[A-Za-z0-9+/]+={0,2}$/.test(img.dataBase64);
    if (
      typeof img !== 'object' ||
      img === null ||
      !isNonEmptyString(img.id) ||
      !validMime ||
      (!hasSafeDataUrl && !hasSafeBase64)
    ) {
      return {
        valid: false,
        error: 'Uma ou mais imagens embutidas estão incompletas, com formato não permitido ou corrompidas.',
      };
    }
  }

  return {
    valid: true,
    snapshot: candidate as VisionBoardSnapshot,
  };
}

/**
 * Runtime guard validating a parsed JSON snapshot payload.
 */
export function isValidSnapshot(value: unknown): value is VisionBoardSnapshot {
  return validateSnapshot(value).valid;
}

function diffByUpdatedAt<T extends { id: string; updatedAt: string }>(
  incoming: readonly T[],
  current: readonly T[],
): EntityMergeDiff {
  const currentMap = new Map(current.map((item) => [item.id, item]));
  const incomingIds = new Set(incoming.map((item) => item.id));

  let toAdd = 0;
  let toUpdate = 0;
  let unchanged = 0;
  let keptCurrent = 0;

  for (const item of incoming) {
    const existing = currentMap.get(item.id);
    if (!existing) {
      toAdd += 1;
      continue;
    }
    const incomingTs = isTimestamp(item.updatedAt);
    const existingTs = isTimestamp(existing.updatedAt);
    if (incomingTs > existingTs) {
      toUpdate += 1;
    } else if (existingTs > incomingTs) {
      keptCurrent += 1;
    } else {
      unchanged += 1;
    }
  }

  for (const existing of current) {
    if (!incomingIds.has(existing.id)) {
      keptCurrent += 1;
    }
  }

  return {
    incomingCount: incoming.length,
    currentCount: current.length,
    toAdd,
    toUpdate,
    keptCurrent,
    unchanged,
  };
}

export function compareSnapshotWithCurrent(
  snapshot: VisionBoardSnapshot,
  currentGoals: readonly VisionGoal[],
  currentTransactions: readonly FinancialTransaction[],
  currentImages: readonly { id: string; updatedAt: string }[],
): SnapshotComparison {
  return {
    exportedAt: snapshot.exportedAt,
    deviceLabel: snapshot.deviceLabel?.trim() || 'Dispositivo não identificado',
    includesImages:
      typeof snapshot.includesImages === 'boolean'
        ? snapshot.includesImages
        : snapshot.images.length > 0,
    goals: diffByUpdatedAt(snapshot.goals, currentGoals),
    transactions: diffByUpdatedAt(snapshot.transactions, currentTransactions),
    images: diffByUpdatedAt(snapshot.images, currentImages),
  };
}

/* ==========================================================================
   Pure merge helper (unit-testable without IndexedDB)
   ========================================================================== */

export function mergeRecordsByUpdatedAt<T extends { id: string; updatedAt: string }>(
  current: readonly T[],
  incoming: readonly T[],
): {
  merged: T[];
  added: number;
  updated: number;
  keptLocal: number;
} {
  const map = new Map(current.map((item) => [item.id, item]));
  const incomingIds = new Set(incoming.map((item) => item.id));

  let added = 0;
  let updated = 0;
  let keptLocal = 0;

  for (const item of incoming) {
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
      added += 1;
      continue;
    }
    if (isTimestamp(item.updatedAt) > isTimestamp(existing.updatedAt)) {
      map.set(item.id, item);
      updated += 1;
    } else if (isTimestamp(existing.updatedAt) > isTimestamp(item.updatedAt)) {
      keptLocal += 1;
    }
  }

  for (const item of current) {
    if (!incomingIds.has(item.id)) {
      keptLocal += 1;
    }
  }

  return {
    merged: Array.from(map.values()),
    added,
    updated,
    keptLocal,
  };
}

/* ==========================================================================
   Export / Replace / Merge against IndexedDB
   ========================================================================== */

export interface ExportSnapshotOptions {
  includeImages?: boolean;
  deviceLabel?: string;
}

/**
 * Exports all local IndexedDB stores into a portable schemaVersion 1 snapshot.
 */
export async function exportSnapshot(
  options: ExportSnapshotOptions = {},
): Promise<VisionBoardSnapshot> {
  const includeImages = options.includeImages ?? true;
  const deviceLabel = options.deviceLabel?.trim() || detectDeviceLabel();

  const db = await openDatabase();
  const tx = db.transaction(
    [STORE_NAMES.goals, STORE_NAMES.transactions, STORE_NAMES.images],
    'readonly',
  );
  const done = transactionDone(tx);

  const [goals, transactions, storedImages] = await Promise.all([
    requestToPromise<VisionGoal[]>(tx.objectStore(STORE_NAMES.goals).getAll()),
    requestToPromise<FinancialTransaction[]>(
      tx.objectStore(STORE_NAMES.transactions).getAll(),
    ),
    includeImages
      ? requestToPromise<StoredImageRecord[]>(tx.objectStore(STORE_NAMES.images).getAll())
      : Promise.resolve<StoredImageRecord[]>([]),
  ]);

  await done;

  const images: SerializedImageRecord[] = includeImages
    ? await Promise.all(
        storedImages.map(async (img) => ({
          id: img.id,
          mimeType: img.mimeType,
          dataUrl: await blobToDataUrl(img.blob, img.mimeType),
          width: img.width,
          height: img.height,
          sizeBytes: img.sizeBytes,
          originalName: img.originalName,
          createdAt: img.createdAt,
          updatedAt: img.updatedAt,
        })),
      )
    : [];

  return {
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    app: 'vision',
    owner: 'saulgabriel',
    exportedAt: new Date().toISOString(),
    deviceLabel,
    includesImages: includeImages,
    goals: goals.map(normalizeGoal),
    transactions: transactions.map(normalizeTransaction),
    images,
  };
}

/**
 * Atomically replaces all local IndexedDB stores with a validated snapshot.
 */
export async function importSnapshot(snapshot: VisionBoardSnapshot): Promise<void> {
  const validation = validateSnapshot(snapshot);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const hydratedImages = snapshot.images.map(hydrateImageRecord);

  const db = await openDatabase();
  const tx = db.transaction(
    [STORE_NAMES.goals, STORE_NAMES.transactions, STORE_NAMES.images],
    'readwrite',
  );
  const done = transactionDone(tx);

  const goalsStore = tx.objectStore(STORE_NAMES.goals);
  const txStore = tx.objectStore(STORE_NAMES.transactions);
  const imgStore = tx.objectStore(STORE_NAMES.images);

  goalsStore.clear();
  txStore.clear();
  imgStore.clear();

  for (const goal of snapshot.goals) {
    goalsStore.put(normalizeGoal(goal));
  }
  for (const item of snapshot.transactions) {
    txStore.put(normalizeTransaction(item));
  }
  for (const image of hydratedImages) {
    imgStore.put(image);
  }

  await done;
}

/**
 * Atomically merges an incoming snapshot into IndexedDB, keeping the record
 * with the most recent `updatedAt` timestamp on ID collisions.
 */
export async function mergeSnapshot(
  snapshot: VisionBoardSnapshot,
): Promise<SnapshotMergeResult> {
  const validation = validateSnapshot(snapshot);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const hydratedImages = snapshot.images.map(hydrateImageRecord);
  const normalizedIncomingTx = snapshot.transactions.map(normalizeTransaction);

  const db = await openDatabase();
  const tx = db.transaction(
    [STORE_NAMES.goals, STORE_NAMES.transactions, STORE_NAMES.images],
    'readwrite',
  );
  const done = transactionDone(tx);

  const goalsStore = tx.objectStore(STORE_NAMES.goals);
  const txStore = tx.objectStore(STORE_NAMES.transactions);
  const imgStore = tx.objectStore(STORE_NAMES.images);

  const [currentGoals, currentTransactions, currentImages] = await Promise.all([
    requestToPromise<VisionGoal[]>(goalsStore.getAll()),
    requestToPromise<FinancialTransaction[]>(txStore.getAll()),
    requestToPromise<StoredImageRecord[]>(imgStore.getAll()),
  ]);

  const goalsMerge = mergeRecordsByUpdatedAt(
    currentGoals.map(normalizeGoal),
    snapshot.goals.map(normalizeGoal),
  );
  const txMerge = mergeRecordsByUpdatedAt(
    currentTransactions.map(normalizeTransaction),
    normalizedIncomingTx,
  );
  const imgMerge = mergeRecordsByUpdatedAt(currentImages, hydratedImages);

  for (const goal of goalsMerge.merged) {
    goalsStore.put(goal);
  }
  for (const item of txMerge.merged) {
    txStore.put(item);
  }
  for (const image of imgMerge.merged) {
    imgStore.put(image);
  }

  await done;

  return {
    goalsAdded: goalsMerge.added,
    goalsUpdated: goalsMerge.updated,
    transactionsAdded: txMerge.added,
    transactionsUpdated: txMerge.updated,
    imagesAdded: imgMerge.added,
    imagesUpdated: imgMerge.updated,
    keptLocal: goalsMerge.keptLocal + txMerge.keptLocal + imgMerge.keptLocal,
  };
}

/**
 * Triggers a native save flow (File System Access API when supported,
 * fallback to anchor download) for saving directly to iCloud Drive.
 */
export async function saveSnapshotToFile(
  snapshot: VisionBoardSnapshot,
  filename: string = SNAPSHOT_FILENAME,
): Promise<'saved' | 'cancelled'> {
  const json = JSON.stringify(snapshot, null, 2);
  const blob = new Blob([json], { type: 'application/json' });

  const savePicker = Reflect.get(window, 'showSaveFilePicker') as
    | ((options: {
        suggestedName: string;
        types: { description: string; accept: Record<string, string[]> }[];
      }) => Promise<{
        createWritable: () => Promise<{
          write: (data: Blob) => Promise<void>;
          close: () => Promise<void>;
        }>;
      }>)
    | undefined;

  if (typeof savePicker === 'function') {
    try {
      const handle = await savePicker({
        suggestedName: filename,
        types: [
          {
            description: 'Snapshot Vision (JSON)',
            accept: { 'application/json': ['.json'] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return 'saved';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall back to standard download on any other picker error
    }
  }

  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return 'saved';
}

/**
 * Returns true if the browser can share the snapshot JSON directly via the
 * native Share Sheet (ideal for iPhone / iPad -> Salvar em Arquivos / iCloud Drive).
 */
export function canShareSnapshotFile(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    const probe = new File(['{}'], SNAPSHOT_FILENAME, { type: 'application/json' });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

export async function shareSnapshotFile(
  snapshot: VisionBoardSnapshot,
  filename: string = SNAPSHOT_FILENAME,
): Promise<'shared' | 'cancelled'> {
  const json = JSON.stringify(snapshot, null, 2);
  const file = new File([json], filename, { type: 'application/json' });

  try {
    await navigator.share({
      title: 'Vision — Backup',
      files: [file],
    });
    return 'shared';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'cancelled';
    }
    throw err;
  }
}
