import { describe, expect, it } from 'bun:test';
import type { FinancialTransaction, VisionGoal } from '../types';
import {
  allocateByWeights,
  calculateAverageMonthlyAvailable,
  calculateConsolidatedProgress2027,
  calculateGoalMetrics,
  calculateGoalPaceStatus,
  calculateGoalProjection,
  calculateMilestones,
  calculateMonthlyCashflow2027,
  calculateMonthsRemaining,
  calculateRequiredMonthlyContribution,
  formatCentsBRL,
  isMonetaryGoal,
  parseBRLToCents,
} from './finance';
import { computeFourByThreeGeometry } from '../db/imageCompression';
import { normalizeGoal, normalizeTransaction } from '../db/repositories';

function makeGoal(overrides: Partial<VisionGoal> = {}): VisionGoal {
  return {
    id: 'goal_1',
    title: 'Reserva Horizonte',
    goalType: 'financeiro',
    category: 'reserva',
    targetCents: 1_200_000, // R$ 12.000,00
    currentCents: 600_000, // R$ 6.000,00
    targetCount: 1,
    currentCount: 0,
    checklistItems: [],
    startDate: '2027-01',
    targetDate: '2027-12',
    priority: 'alta',
    order: 0,
    archived: false,
    createdAt: '2027-01-01T00:00:00.000Z',
    updatedAt: '2027-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('Vision — Financial Engine', () => {
  it('formats and parses integer cents in pt-BR BRL accurately', () => {
    expect(formatCentsBRL(125050).replace(/\u00A0/g, ' ')).toBe('R$ 1.250,50');
    expect(formatCentsBRL(125050, { privacyMode: true })).toBe('R$ •••••');
    expect(parseBRLToCents('R$ 1.250,50')).toBe(125050);
    expect(parseBRLToCents('1250.50')).toBe(125050);
    expect(parseBRLToCents('1.250')).toBe(125000);
    expect(parseBRLToCents('-45,90')).toBe(-4590);
  });

  it('computes inclusive remaining months and ceiling monthly contribution', () => {
    expect(calculateMonthsRemaining('2027-12', '2027-01')).toBe(12);
    expect(calculateMonthsRemaining('2027-12', '2027-12')).toBe(1);
    expect(calculateMonthsRemaining('2027-12', '2028-01')).toBe(0);

    // 100_001 cents over 3 months => ceil(33333.66) = 33334 cents
    expect(
      calculateRequiredMonthlyContribution(100_001, 0, '2027-03', '2027-01'),
    ).toBe(33_334);

    // Already completed => 0
    expect(
      calculateRequiredMonthlyContribution(500_000, 500_000, '2027-12', '2027-06'),
    ).toBe(0);
  });

  it('evaluates pace status: No ritmo, Acelerar, Concluída', () => {
    const onTrack = makeGoal({ targetCents: 1_200_000, currentCents: 600_000 });
    expect(calculateGoalPaceStatus(onTrack, '2027-07')).toBe('No ritmo');

    const behind = makeGoal({ targetCents: 1_200_000, currentCents: 400_000 });
    expect(calculateGoalPaceStatus(behind, '2027-07')).toBe('Acelerar');

    const done = makeGoal({ targetCents: 1_200_000, currentCents: 1_250_000 });
    expect(calculateGoalPaceStatus(done, '2027-07')).toBe('Concluída');

    const overdue = makeGoal({
      targetCents: 1_200_000,
      currentCents: 1_100_000,
      targetDate: '2027-06',
    });
    expect(calculateGoalPaceStatus(overdue, '2027-07')).toBe('Acelerar');
  });

  it('calculates 25%, 50%, 75%, 100% milestones accurately', () => {
    const milestones = calculateMilestones(625_000, 1_000_000);
    expect(milestones.map((m) => m.percent)).toEqual([25, 50, 75, 100]);
    expect(milestones.map((m) => m.reached)).toEqual([true, true, false, false]);
    expect(milestones[2]?.remainingCents).toBe(125_000);
    expect(milestones[2]?.bandProgress).toBe(0.5);
  });

  it('computes consolidated 2027 progress across active goals only', () => {
    const goals: VisionGoal[] = [
      makeGoal({ id: 'g1', targetCents: 1_000_000, currentCents: 1_000_000 }), // Concluída
      makeGoal({ id: 'g2', targetCents: 1_200_000, currentCents: 600_000 }), // No ritmo em 2027-07
      makeGoal({ id: 'g3', targetCents: 1_200_000, currentCents: 200_000 }), // Acelerar em 2027-07
      makeGoal({ id: 'g4', targetCents: 500_000, currentCents: 0, archived: true }), // Ignored
    ];

    const summary = calculateConsolidatedProgress2027(goals, '2027-07');
    expect(summary.totalGoals).toBe(4);
    expect(summary.activeGoals).toBe(3);
    expect(summary.completedGoals).toBe(1);
    expect(summary.onTrackGoals).toBe(1);
    expect(summary.accelerateGoals).toBe(1);
    expect(summary.totalTargetCents).toBe(3_400_000);
    expect(summary.totalCurrentCents).toBe(1_800_000);
    expect(summary.totalRemainingCents).toBe(1_600_000);
    expect(summary.overallProgressPercent).toBe(52.9);

    const g2Metrics = calculateGoalMetrics(goals[1]!, '2027-07');
    expect(g2Metrics.highestMilestoneReached).toBe(50);
    expect(g2Metrics.nextMilestone?.percent).toBe(75);
  });

  it('calculates Jan–Dec 2027 monthly cashflow, surplus, average available, and cumulative balance', () => {
    const transactions: FinancialTransaction[] = [
      {
        id: 't1',
        type: 'entrada',
        amountCents: 1_000_000,
        date: '2027-01-05',
        month: '2027-01',
        description: 'Salário Jan',
        category: 'renda',
        recurring: true,
        createdAt: '2027-01-05T10:00:00Z',
        updatedAt: '2027-01-05T10:00:00Z',
      },
      {
        id: 't2',
        type: 'saida_fixa',
        amountCents: 400_000,
        date: '2027-01-10',
        month: '2027-01',
        description: 'Aluguel Jan',
        category: 'moradia',
        recurring: true,
        createdAt: '2027-01-10T10:00:00Z',
        updatedAt: '2027-01-10T10:00:00Z',
      },
      {
        id: 't2b',
        type: 'saida_variavel',
        amountCents: 200_000,
        date: '2027-01-12',
        month: '2027-01',
        description: 'Mercado Jan',
        category: 'mercado',
        recurring: false,
        createdAt: '2027-01-12T10:00:00Z',
        updatedAt: '2027-01-12T10:00:00Z',
      },
      {
        id: 't3',
        type: 'aporte_meta',
        amountCents: 250_000,
        date: '2027-01-15',
        month: '2027-01',
        description: 'Aporte Meta 1',
        category: 'aporte',
        goalId: 'goal_1',
        recurring: false,
        createdAt: '2027-01-15T10:00:00Z',
        updatedAt: '2027-01-15T10:00:00Z',
      },
      {
        id: 't4',
        type: 'entrada',
        amountCents: 1_000_000,
        date: '2027-02-05',
        month: '2027-02',
        description: 'Salário Fev',
        category: 'renda',
        recurring: true,
        createdAt: '2027-02-05T10:00:00Z',
        updatedAt: '2027-02-05T10:00:00Z',
      },
      {
        id: 't5',
        type: 'saida_fixa',
        amountCents: 700_000,
        date: '2027-02-12',
        month: '2027-02',
        description: 'Custos fixos Fev',
        category: 'moradia',
        recurring: true,
        createdAt: '2027-02-12T10:00:00Z',
        updatedAt: '2027-02-12T10:00:00Z',
      },
    ];

    const months = calculateMonthlyCashflow2027(transactions, 2027);
    expect(months).toHaveLength(12);
    expect(months[0]?.month).toBe('2027-01');
    expect(months[0]?.shortLabel).toBe('Jan');
    expect(months[0]?.fixedExpenseCents).toBe(400_000);
    expect(months[0]?.variableExpenseCents).toBe(200_000);
    expect(months[0]?.expenseCents).toBe(600_000);
    expect(months[0]?.netSurplusCents).toBe(400_000);
    expect(months[0]?.freeCashCents).toBe(150_000);
    expect(months[0]?.cumulativeBalanceCents).toBe(150_000);

    expect(months[1]?.month).toBe('2027-02');
    expect(months[1]?.netSurplusCents).toBe(300_000);
    expect(months[1]?.freeCashCents).toBe(300_000);
    expect(months[1]?.cumulativeBalanceCents).toBe(450_000);

    expect(months[11]?.month).toBe('2027-12');
    expect(months[11]?.shortLabel).toBe('Dez');
    expect(months[11]?.cumulativeBalanceCents).toBe(450_000);

    const avg = calculateAverageMonthlyAvailable(months);
    expect(avg.monthsWithData).toBe(2);
    expect(avg.averageCents).toBe(350_000);
  });

  it('projects goal completion from contribution history or planned amount', () => {
    const goal = makeGoal({
      id: 'g_proj',
      targetCents: 1_000_000,
      currentCents: 400_000,
      targetDate: '2027-06',
    });
    const history: FinancialTransaction[] = [
      {
        id: 'c1',
        type: 'aporte_meta',
        amountCents: 200_000,
        date: '2027-01-10',
        month: '2027-01',
        description: 'Aporte 1',
        category: 'aporte',
        goalId: 'g_proj',
        recurring: false,
        createdAt: '2027-01-10T10:00:00Z',
        updatedAt: '2027-01-10T10:00:00Z',
      },
      {
        id: 'c2',
        type: 'aporte_meta',
        amountCents: 200_000,
        date: '2027-02-10',
        month: '2027-02',
        description: 'Aporte 2',
        category: 'aporte',
        goalId: 'g_proj',
        recurring: false,
        createdAt: '2027-02-10T10:00:00Z',
        updatedAt: '2027-02-10T10:00:00Z',
      },
    ];

    const fromHistory = calculateGoalProjection(goal, history, '2027-03');
    expect(fromHistory.source).toBe('historico');
    expect(fromHistory.averageMonthlyCents).toBe(200_000);
    // 600_000 remaining at 200_000/mo starting 2027-03 => Mar, Abr, Mai => 2027-05
    expect(fromHistory.completionMonth).toBe('2027-05');
    expect(fromHistory.monthsVsTarget).toBe(-1);
    expect(fromHistory.withinHorizon).toBe(true);

    const plannedGoal = makeGoal({
      id: 'g_plan',
      targetCents: 1_000_000,
      currentCents: 0,
      plannedMonthlyCents: 100_000,
      targetDate: '2027-08',
    });
    const fromPlanned = calculateGoalProjection(plannedGoal, [], '2027-01');
    expect(fromPlanned.source).toBe('planejado');
    expect(fromPlanned.completionMonth).toBe('2027-10');
    expect(fromPlanned.monthsVsTarget).toBe(2);
    expect(fromPlanned.withinHorizon).toBe(true);
  });

  it('allocates surplus proportionally by weight respecting remaining caps', () => {
    const shares = allocateByWeights(1_000, [
      { weight: 1, cap: 200 },
      { weight: 1, cap: 1_000 },
      { weight: 2, cap: 1_000 },
    ]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(1_000);
    expect(shares[0]).toBe(200);
  });

  it('normalizes legacy Phase 1 transaction types safely', () => {
    const legacy = {
      id: 'leg_1',
      type: 'income',
      amountCents: 100,
      date: '2027-01-01',
      month: '2027-01',
      description: 'Legacy',
      category: 'renda',
      recurring: false,
      createdAt: '2027-01-01T00:00:00Z',
      updatedAt: '2027-01-01T00:00:00Z',
    } as unknown as FinancialTransaction;

    expect(normalizeTransaction(legacy).type).toBe('entrada');
  });

  it('computes exact 4:3 crop geometry for wide and tall images', () => {
    const wide = computeFourByThreeGeometry(2400, 1200, 1200);
    expect(wide.targetWidth).toBe(1200);
    expect(wide.targetHeight).toBe(900);
    expect(wide.sw / wide.sh).toBeCloseTo(4 / 3, 5);
    expect(wide.sx).toBe(400);

    const tall = computeFourByThreeGeometry(800, 1600, 1200);
    expect(tall.targetWidth).toBe(800);
    expect(tall.targetHeight).toBe(600);
    expect(tall.sw / tall.sh).toBeCloseTo(4 / 3, 5);
    expect(tall.sy).toBe(500);
  });

  it('supports contador goals with numeric progress and completion status', () => {
    const running = makeGoal({
      id: 'g_run',
      title: 'Fazer 5 corridas de 5km',
      goalType: 'contador',
      category: 'saude',
      targetCents: 0,
      currentCents: 0,
      targetCount: 5,
      currentCount: 2,
      unitLabel: 'corridas',
      targetDate: '2027-12',
    });

    const metrics = calculateGoalMetrics(running, '2027-05');
    expect(isMonetaryGoal(running)).toBe(false);
    expect(metrics.progressPercent).toBe(40);
    expect(metrics.remainingCents).toBe(0);
    expect(metrics.requiredMonthlyCents).toBe(0);
    expect(metrics.status).toBe('No ritmo');

    const overAchieved = makeGoal({
      ...running,
      currentCount: 7,
    });
    const overMetrics = calculateGoalMetrics(overAchieved, '2027-05');
    expect(overMetrics.progressPercent).toBe(100);
    expect(overMetrics.status).toBe('Concluída');
  });

  it('supports binary marco and checklist marco goals', () => {
    const binaryOpen = makeGoal({
      id: 'g_gym',
      title: 'Matricular na academia',
      goalType: 'marco',
      category: 'saude',
      targetCents: 0,
      currentCents: 0,
      completedAt: undefined,
      checklistItems: [],
    });
    expect(calculateGoalMetrics(binaryOpen, '2027-06').progressPercent).toBe(0);
    expect(calculateGoalMetrics(binaryOpen, '2027-06').status).toBe('No ritmo');

    const binaryDone = { ...binaryOpen, completedAt: '2027-02-10T12:00:00.000Z' };
    expect(calculateGoalMetrics(binaryDone, '2027-06').progressPercent).toBe(100);
    expect(calculateGoalMetrics(binaryDone, '2027-06').status).toBe('Concluída');

    const checklistGoal = makeGoal({
      id: 'g_biz',
      title: 'Começar um negócio',
      goalType: 'marco',
      category: 'negocios',
      targetCents: 0,
      currentCents: 0,
      checklistItems: [
        { id: 's1', label: 'Validar ideia', done: true },
        { id: 's2', label: 'Criar landing page', done: true },
        { id: 's3', label: 'Primeira venda', done: false },
        { id: 's4', label: 'Abrir CNPJ', done: false },
      ],
    });
    const checkMetrics = calculateGoalMetrics(checklistGoal, '2027-06');
    expect(checkMetrics.progressPercent).toBe(50);
    expect(checkMetrics.status).toBe('No ritmo');

    const checklistDone = {
      ...checklistGoal,
      checklistItems: checklistGoal.checklistItems.map((i) => ({ ...i, done: true })),
    };
    expect(calculateGoalMetrics(checklistDone, '2027-06').progressPercent).toBe(100);
    expect(calculateGoalMetrics(checklistDone, '2027-06').status).toBe('Concluída');
  });

  it('supports wishlist goals with and without price', () => {
    const wishWithPrice = makeGoal({
      id: 'w_price',
      title: 'Relógio mecânico',
      goalType: 'financeiro',
      category: 'wishlist',
      targetCents: 300_000,
      currentCents: 150_000,
    });
    expect(isMonetaryGoal(wishWithPrice)).toBe(true);
    expect(calculateGoalMetrics(wishWithPrice, '2027-07').progressPercent).toBe(50);

    const wishNoPrice = makeGoal({
      id: 'w_free',
      title: 'Tênis corrida neutro',
      goalType: 'financeiro',
      category: 'wishlist',
      targetCents: 0,
      currentCents: 0,
      completedAt: undefined,
    });
    expect(isMonetaryGoal(wishNoPrice)).toBe(false);
    expect(calculateGoalMetrics(wishNoPrice, '2027-07').progressPercent).toBe(0);
    expect(calculateGoalMetrics(wishNoPrice, '2027-07').status).toBe('No ritmo');

    const wishAcquired = { ...wishNoPrice, completedAt: '2027-03-01T10:00:00.000Z' };
    expect(calculateGoalMetrics(wishAcquired, '2027-07').progressPercent).toBe(100);
    expect(calculateGoalMetrics(wishAcquired, '2027-07').status).toBe('Concluída');
  });

  it('isolates financial totals and projections from non-financial goals', () => {
    const goals: VisionGoal[] = [
      makeGoal({ id: 'fin_1', targetCents: 1_200_000, currentCents: 600_000 }), // 50%, req 100_000/mo in 2027-07
      makeGoal({
        id: 'cnt_1',
        goalType: 'contador',
        category: 'saude',
        targetCents: 999_999, // even if stale cents existed, must be ignored!
        currentCents: 555_555,
        targetCount: 3,
        currentCount: 3,
        unitLabel: 'livros',
      }),
      makeGoal({
        id: 'mrc_1',
        goalType: 'marco',
        category: 'espiritualidade',
        targetCents: 888_888, // must be ignored!
        currentCents: 0,
        completedAt: '2027-04-01T00:00:00.000Z',
      }),
      makeGoal({
        id: 'wsh_free',
        goalType: 'financeiro',
        category: 'wishlist',
        targetCents: 0,
        currentCents: 0,
      }),
    ];

    const summary = calculateConsolidatedProgress2027(goals, '2027-07');
    expect(summary.activeGoals).toBe(4);
    expect(summary.financialGoals).toBe(1);
    expect(summary.nonFinancialGoals).toBe(3);
    expect(summary.completedGoals).toBe(2);
    expect(summary.totalTargetCents).toBe(1_200_000);
    expect(summary.totalCurrentCents).toBe(600_000);
    expect(summary.totalRemainingCents).toBe(600_000);
    expect(summary.totalRequiredMonthlyCents).toBe(100_000);
    expect(summary.overallProgressPercent).toBe(50);

    const counterProjection = calculateGoalProjection(goals[1]!, [], '2027-07');
    expect(counterProjection.averageMonthlyCents).toBe(0);
    expect(counterProjection.totalContributedCents).toBe(0);
    expect(counterProjection.source).toBe('nenhum');
  });

  it('normalizes legacy goals without multitype fields safely to financeiro', () => {
    const legacy = {
      id: 'leg_goal',
      title: 'Meta Antiga',
      category: 'reserva',
      targetCents: 500_000,
      currentCents: 100_000,
      startDate: '2027-01',
      targetDate: '2027-12',
      priority: 'alta',
      order: 0,
      archived: false,
      createdAt: '2027-01-01T00:00:00.000Z',
      updatedAt: '2027-01-01T00:00:00.000Z',
    } as Partial<VisionGoal> & Pick<VisionGoal, 'id' | 'title'>;

    const normalized = normalizeGoal(legacy);
    expect(normalized.goalType).toBe('financeiro');
    expect(normalized.targetCount).toBe(1);
    expect(normalized.currentCount).toBe(0);
    expect(normalized.checklistItems).toEqual([]);
  });
});
