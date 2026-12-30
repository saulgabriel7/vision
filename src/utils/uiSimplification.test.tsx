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
import { GOAL_TYPE_OPTIONS } from './labels';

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
    order: 0,
    archived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('Vision — Simplified UI & Design System Contracts', () => {
  it('exposes the 3 simplified tracking formats in order: Simples, Com valor (R$), Por contagem', () => {
    expect(GOAL_TYPE_OPTIONS).toEqual([
      { value: 'marco', label: 'Simples', createLabel: 'Simples' },
      { value: 'financeiro', label: 'Com valor', createLabel: 'Com valor (R$)' },
      { value: 'contador', label: 'Por contagem', createLabel: 'Por contagem' },
    ]);
  });

  it('configures 1-step goal creation with category-linked tracking, automatic cover + HTML reference, and no etapas/why/prazo', () => {
    const drawerSource = readFileSync(
      join(ROOT_DIR, 'src/components/board/GoalDrawer.tsx'),
      'utf8',
    );

    expect(drawerSource).toContain('handleCategoryChange');
    expect(drawerSource).toContain('Como acompanhar');
    expect(drawerSource).toContain(
      'Capa 4:3 e referência personalizada serão geradas automaticamente com IA ao salvar.',
    );
    expect(drawerSource).toContain('await createGoal(toInput(), null)');
    expect(drawerSource).toContain('Referência personalizada');
    expect(drawerSource).not.toContain('Etapas (opcional)');
    expect(drawerSource).not.toContain('Por que essa meta importa');
    expect(drawerSource).not.toContain('MonthYearSelect');
    expect(drawerSource).not.toContain('Informe um valor alvo maior que zero');
    expect(drawerSource).not.toContain('Passo 01 / 02');
    // Edit mode retains full manual cover management
    expect(drawerSource).toContain('Trocar capa');
    expect(drawerSource).toContain('Regenerar com IA');
    expect(drawerSource).toContain('Remover capa');
  });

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

    expect(html).toContain('Acesso pessoal');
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

    const boardSource = readFileSync(join(ROOT_DIR, 'src/pages/BoardPage.tsx'), 'utf8');
    expect(boardSource).not.toContain('Em foco agora');
  });

  it('enforces editorial motion contracts: reducedMotion, layoutIds, GPU transforms, and CSS shimmer tokens', () => {
    const appSource = readFileSync(join(ROOT_DIR, 'src/App.tsx'), 'utf8');
    expect(appSource).toContain('<MotionConfig reducedMotion="user">');

    const boardSource = readFileSync(join(ROOT_DIR, 'src/pages/BoardPage.tsx'), 'utf8');
    expect(boardSource).toContain('layoutId="board-filter-pill"');
    expect(boardSource).toContain('staggerChildren: 0.045');
    expect(boardSource).toContain('mode="popLayout"');

    const cardSource = readFileSync(join(ROOT_DIR, 'src/components/board/GoalCard.tsx'), 'utf8');
    expect(cardSource).toContain('whileTap={{ scale: 0.96 }}');
    expect(cardSource).toContain('key={goal.currentCount}');
    expect(cardSource).toContain('zoomOnHover');

    const coverSource = readFileSync(join(ROOT_DIR, 'src/components/ui/GoalCover.tsx'), 'utf8');
    expect(coverSource).toContain('group-hover:scale-[1.025]');

    const drawerSource = readFileSync(join(ROOT_DIR, 'src/components/board/GoalDrawer.tsx'), 'utf8');
    expect(drawerSource).toContain('layoutId="goal-type-active"');
    expect(drawerSource).toContain('editorial-shimmer');
    expect(drawerSource).toContain('key="guide-loading"');
    expect(drawerSource).toContain('key="guide-content"');
    expect(drawerSource).toContain('key="guide-empty"');

    const progressSource = readFileSync(join(ROOT_DIR, 'src/components/ui/ProgressBar.tsx'), 'utf8');
    expect(progressSource).toContain('scaleX: clamped / 100');
    expect(progressSource).toContain('origin-left');

    const ritmoSource = readFileSync(join(ROOT_DIR, 'src/pages/RitmoPage.tsx'), 'utf8');
    expect(ritmoSource).toContain('initial={{ scaleY: 0 }}');
    expect(ritmoSource).toContain('delay: index * 0.03');

    const cssSource = readFileSync(join(ROOT_DIR, 'src/index.css'), 'utf8');
    expect(cssSource).toContain('.editorial-shimmer');
    expect(cssSource).toContain('var(--bg-subtle)');
    expect(cssSource).toContain('var(--surface)');
  });
});
