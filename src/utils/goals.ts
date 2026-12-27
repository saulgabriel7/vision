/**
 * Vision — Demo goals (illustrative, no personal balances or income)
 * Author: saulgabriel
 */

import type { VisionGoal, YearMonth } from '../types';
import { createId } from './ids';

type DemoSeed = Pick<
  VisionGoal,
  'title' | 'category' | 'targetCents' | 'targetDate' | 'priority' | 'why'
>;

const DEMO_SEEDS: readonly DemoSeed[] = [
  {
    title: 'Viagem de inverno pela Patagônia',
    category: 'viagem',
    targetCents: 1_800_000,
    targetDate: '2027-07',
    priority: 'media',
    why: 'Uma pausa planejada e paga à vista, para atravessar o ano com fôlego.',
  },
  {
    title: 'Reserva de tranquilidade',
    category: 'reserva',
    targetCents: 3_000_000,
    targetDate: '2027-12',
    priority: 'alta',
    why: 'Meses de custo de vida protegidos, para decidir com calma e sem pressa.',
  },
  {
    title: 'Especialização profissional',
    category: 'educacao',
    targetCents: 960_000,
    targetDate: '2027-09',
    priority: 'media',
    why: 'Investir em repertório para ampliar as escolhas a partir de 2028.',
  },
];

export function buildDemoGoals(
  referenceMonth: YearMonth,
  startOrder: number,
  nowIso: string,
): VisionGoal[] {
  return DEMO_SEEDS.map((seed, index) => ({
    id: createId('goal'),
    ...seed,
    subtitle: 'Demonstração',
    currentCents: 0,
    startDate: referenceMonth,
    archived: false,
    demo: true,
    order: startOrder + index,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));
}
