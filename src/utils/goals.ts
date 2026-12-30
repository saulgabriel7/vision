/**
 * Vision — Demo goals (illustrative, no personal balances or income)
 * Author: saulgabriel
 */

import type { VisionGoal, YearMonth } from '../types';
import { addMonths, formatYearMonth, parseYearMonth } from './finance';
import { createId } from './ids';

type DemoSeed = Pick<
  VisionGoal,
  'title' | 'category' | 'targetCents' | 'priority' | 'why'
> & {
  targetOffsetMonths: number;
  endOfYear?: boolean;
};

const DEMO_SEEDS: readonly DemoSeed[] = [
  {
    title: 'Viagem de inverno pela Patagônia',
    category: 'viagem',
    targetCents: 1_800_000,
    targetOffsetMonths: 6,
    priority: 'media',
    why: 'Uma pausa planejada e paga à vista, para atravessar o ano com fôlego.',
  },
  {
    title: 'Reserva de tranquilidade',
    category: 'reserva',
    targetCents: 3_000_000,
    targetOffsetMonths: 11,
    endOfYear: true,
    priority: 'alta',
    why: 'Meses de custo de vida protegidos, para decidir com calma e sem pressa.',
  },
  {
    title: 'Especialização profissional',
    category: 'educacao',
    targetCents: 960_000,
    targetOffsetMonths: 8,
    priority: 'media',
    why: 'Investir em repertório para ampliar as escolhas no próximo ciclo.',
  },
];

export function buildDemoGoals(
  referenceMonth: YearMonth,
  startOrder: number,
  nowIso: string,
): VisionGoal[] {
  const { year } = parseYearMonth(referenceMonth);
  return DEMO_SEEDS.map(({ targetOffsetMonths, endOfYear, ...seed }, index) => ({
    id: createId('goal'),
    ...seed,
    targetDate: endOfYear ? formatYearMonth(year, 12) : addMonths(referenceMonth, targetOffsetMonths),
    goalType: 'financeiro',
    subtitle: 'Demonstração',
    currentCents: 0,
    targetCount: 1,
    currentCount: 0,
    checklistItems: [],
    startDate: referenceMonth,
    archived: false,
    demo: true,
    order: startOrder + index,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));
}
