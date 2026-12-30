import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { AppProvider } from '../components/AppContext';
import { AuthProvider } from '../components/AuthContext';
import { ToastProvider } from '../components/Toast';
import { CashSummary } from '../components/caixa/CashSummary';
import { LoginPage } from '../pages/LoginPage';
import type { FinancialTransaction, VisionGoal } from '../types';
import {
  calculateAnnualRevenueSummary,
  calculateGoalMetrics,
} from './finance';

const ROOT_DIR = join(import.meta.dir, '..', '..');

const MODIFIED_UI_FILES = [
  'src/components/DataContext.tsx',
  'src/components/board/GoalCard.tsx',
  'src/components/board/GoalDrawer.tsx',
  'src/components/board/AporteModal.tsx',
  'src/components/board/MilestoneMemoryModal.tsx',
  'src/components/caixa/CashSummary.tsx',
  'src/components/caixa/TransactionForm.tsx',
  'src/components/caixa/TransactionList.tsx',
  'src/pages/BoardPage.tsx',
  'src/pages/CaixaPage.tsx',
  'src/pages/RitmoPage.tsx',
  'src/pages/LoginPage.tsx',
  'src/pages/SyncPage.tsx',
  'src/utils/errorMessages.ts',
] as const;

function makeGoal(overrides: Partial<VisionGoal> = {}): VisionGoal {
  return {
    id: 'goal_ui_1',
    title: 'Viagem para Kyoto',
    goalType: 'financeiro',
    category: 'viagem',
    targetCents: 1_500_000,
    currentCents: 300_000,
    targetCount: 1,
    currentCount: 0,
    checklistItems: [],
    startDate: '2026-01',
    targetDate: '2026-10',
    priority: 'alta',
    order: 0,
    archived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('Vision — Simplified UI & Design System Contracts', () => {
  it('renders CashSummary focused strictly on annual & monthly revenue with .privacy-value on BRL figures', () => {
    const txs: FinancialTransaction[] = [
      {
        id: 'tx_1',
        type: 'entrada',
        amountCents: 1_250_000,
        date: '2026-03-10',
        month: '2026-03',
        description: 'Faturamento · Março',
        category: 'faturamento',
        recurring: false,
        createdAt: '2026-03-10T10:00:00Z',
        updatedAt: '2026-03-10T10:00:00Z',
      },
      {
        id: 'tx_old_expense',
        type: 'saida_fixa',
        amountCents: 500_000,
        date: '2026-03-12',
        month: '2026-03',
        description: 'Aluguel antigo',
        category: 'moradia',
        recurring: false,
        createdAt: '2026-03-12T10:00:00Z',
        updatedAt: '2026-03-12T10:00:00Z',
      },
    ];

    const revenue = calculateAnnualRevenueSummary(txs, 2026);
    const march = revenue.months.find((m) => m.month === '2026-03')!;

    const html = renderToStaticMarkup(
      <ToastProvider>
        <AppProvider>
          <CashSummary revenue={revenue} selectedMonth={march} />
        </AppProvider>
      </ToastProvider>,
    );

    expect(html).toContain('Total faturado em 2026');
    expect(html).toContain('Faturado em Março');
    expect(html).toContain('Média mensal');
    expect(html).toContain('Entradas no ano');
    expect(html).toContain('privacy-value');
    expect(html).toContain('tabular-nums');
    expect(html).not.toContain('Saídas fixas');
    expect(html).not.toContain('Saídas variáveis');
    expect(html).not.toContain('Sobra disponível');
    expect(html).not.toContain('Distribuir sobra');
  });

  it('renders LoginPage without technical .env/SQL setup banners and with editorial typography', () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <AppProvider>
          <AuthProvider>
            <LoginPage />
          </AuthProvider>
        </AppProvider>
      </ToastProvider>,
    );

    expect(html).toContain('03 · Faturamento');
    expect(html).not.toContain('VITE_SUPABASE_URL');
    expect(html).not.toContain('supabase/schema.sql');
    expect(html).not.toContain('.env.local');
  });

  it('marks financial goals concluded via completedAt without requiring full contribution', () => {
    const openGoal = makeGoal();
    const openMetrics = calculateGoalMetrics(openGoal, '2026-06');
    expect(openMetrics.status).not.toBe('Concluída');
    expect(openMetrics.remainingCents).toBe(1_200_000);

    const closedGoal = makeGoal({ completedAt: '2026-06-20T15:00:00.000Z' });
    const closedMetrics = calculateGoalMetrics(closedGoal, '2026-06');
    expect(closedMetrics.status).toBe('Concluída');
    expect(closedMetrics.progressPercent).toBe(100);
    expect(closedMetrics.remainingCents).toBe(0);
    expect(closedMetrics.requiredMonthlyCents).toBe(0);
  });

  it('enforces DESIGN.md contracts across modified UI files: zero emojis, zero hex colors, zero technical SQL/RLS leaks', () => {
    const emojiPattern = /\p{Extended_Pictographic}/u;
    const hexColorPattern = /#[0-9a-fA-F]{3,8}\b/;

    for (const relPath of MODIFIED_UI_FILES) {
      const source = readFileSync(join(ROOT_DIR, relPath), 'utf8');
      expect(emojiPattern.test(source)).toBe(false);
      expect(hexColorPattern.test(source)).toBe(false);
    }

    const syncSource = readFileSync(join(ROOT_DIR, 'src/pages/SyncPage.tsx'), 'utf8');
    expect(syncSource).not.toContain('auth.uid()');
    expect(syncSource).not.toContain('Tabela:');
    expect(syncSource).not.toContain('Bucket:');
    expect(syncSource).not.toContain('visibilitychange');
  });
});
