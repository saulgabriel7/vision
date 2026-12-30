import { describe, expect, it } from 'bun:test';
import { SNAPSHOT_SCHEMA_VERSION, type VisionBoardSnapshot, type VisionGoal } from '../types';
import {
  compareSnapshotWithCurrent,
  mergeRecordsByUpdatedAt,
  validateSnapshot,
} from './snapshot';

function makeGoal(id: string, updatedAt: string, overrides: Partial<VisionGoal> = {}): VisionGoal {
  return {
    id,
    title: `Meta ${id}`,
    goalType: 'financeiro',
    category: 'reserva',
    targetCents: 1_000_000,
    currentCents: 100_000,
    targetCount: 1,
    currentCount: 0,
    checklistItems: [],
    startDate: '2027-01',
    targetDate: '2027-12',
    priority: 'alta',
    order: 0,
    archived: false,
    createdAt: '2027-01-01T00:00:00.000Z',
    updatedAt,
    ...overrides,
  };
}

describe('Vision — Snapshot Validation & Merge', () => {
  it('validates schemaVersion 1 snapshots and rejects invalid payloads', () => {
    const valid: VisionBoardSnapshot = {
      schemaVersion: SNAPSHOT_SCHEMA_VERSION,
      app: 'vision',
      owner: 'saulgabriel',
      exportedAt: '2027-03-01T12:00:00.000Z',
      deviceLabel: 'Mac',
      includesImages: true,
      goals: [makeGoal('g1', '2027-03-01T11:00:00.000Z')],
      transactions: [
        {
          id: 't1',
          type: 'entrada',
          amountCents: 500_000,
          date: '2027-03-01',
          month: '2027-03',
          description: 'Entrada',
          category: 'renda',
          recurring: false,
          createdAt: '2027-03-01T11:00:00.000Z',
          updatedAt: '2027-03-01T11:00:00.000Z',
        },
      ],
      images: [
        {
          id: 'img1',
          mimeType: 'image/webp',
          dataUrl: 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=',
          width: 4,
          height: 3,
          sizeBytes: 34,
          createdAt: '2027-03-01T11:00:00.000Z',
          updatedAt: '2027-03-01T11:00:00.000Z',
        },
      ],
    };

    expect(validateSnapshot(valid).valid).toBe(true);
    expect(validateSnapshot({ ...valid, schemaVersion: 2 }).valid).toBe(false);
    expect(validateSnapshot({ ...valid, goals: [{ id: 'x', targetCents: 12.5 }] }).valid).toBe(false);
    expect(validateSnapshot(null).valid).toBe(false);
  });

  it('merges records keeping the most recent updatedAt timestamp', () => {
    const current = [
      makeGoal('g1', '2027-02-01T10:00:00.000Z', { title: 'Antigo Local' }),
      makeGoal('g2', '2027-05-01T10:00:00.000Z', { title: 'Mais Novo Local' }),
      makeGoal('g3', '2027-03-01T10:00:00.000Z', { title: 'Só Local' }),
    ];
    const incoming = [
      makeGoal('g1', '2027-04-01T10:00:00.000Z', { title: 'Mais Novo Arquivo' }),
      makeGoal('g2', '2027-01-01T10:00:00.000Z', { title: 'Antigo Arquivo' }),
      makeGoal('g4', '2027-04-02T10:00:00.000Z', { title: 'Novo do Arquivo' }),
    ];

    const result = mergeRecordsByUpdatedAt(current, incoming);
    const byId = new Map(result.merged.map((g) => [g.id, g.title]));

    expect(result.added).toBe(1);
    expect(result.updated).toBe(1);
    expect(result.keptLocal).toBe(2);
    expect(byId.get('g1')).toBe('Mais Novo Arquivo');
    expect(byId.get('g2')).toBe('Mais Novo Local');
    expect(byId.get('g3')).toBe('Só Local');
    expect(byId.get('g4')).toBe('Novo do Arquivo');
  });

  it('computes comparative summary between incoming snapshot and local state', () => {
    const currentGoals = [makeGoal('g1', '2027-02-01T10:00:00.000Z')];
    const snapshot: VisionBoardSnapshot = {
      schemaVersion: SNAPSHOT_SCHEMA_VERSION,
      app: 'vision',
      owner: 'saulgabriel',
      exportedAt: '2027-06-01T12:00:00.000Z',
      deviceLabel: 'iPhone',
      includesImages: false,
      goals: [
        makeGoal('g1', '2027-05-01T10:00:00.000Z'),
        makeGoal('g2', '2027-05-02T10:00:00.000Z'),
      ],
      transactions: [],
      images: [],
    };

    const comparison = compareSnapshotWithCurrent(snapshot, currentGoals, [], []);
    expect(comparison.deviceLabel).toBe('iPhone');
    expect(comparison.includesImages).toBe(false);
    expect(comparison.goals.currentCount).toBe(1);
    expect(comparison.goals.incomingCount).toBe(2);
    expect(comparison.goals.toAdd).toBe(1);
    expect(comparison.goals.toUpdate).toBe(1);
  });

  it('rejects prototype pollution keys, negative/unsafe cents, and SVG data URLs', () => {
    const polluted = JSON.parse(
      '{"schemaVersion":1,"goals":[],"transactions":[],"images":[],"__proto__":{"polluted":true}}',
    );
    expect(validateSnapshot(polluted).valid).toBe(false);

    const negativeGoal = {
      schemaVersion: 1,
      goals: [{ id: 'g1', title: 'Bad', targetCents: -100, currentCents: 0 }],
      transactions: [],
      images: [],
    };
    expect(validateSnapshot(negativeGoal).valid).toBe(false);

    const unsafeTx = {
      schemaVersion: 1,
      goals: [],
      transactions: [{ id: 't1', amountCents: Number.MAX_SAFE_INTEGER + 10 }],
      images: [],
    };
    expect(validateSnapshot(unsafeTx).valid).toBe(false);

    const svgImage = {
      schemaVersion: 1,
      goals: [],
      transactions: [],
      images: [
        {
          id: 'img_svg',
          mimeType: 'image/svg+xml',
          dataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
        },
      ],
    };
    expect(validateSnapshot(svgImage).valid).toBe(false);
  });
});
