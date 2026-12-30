import { afterEach, describe, expect, it } from 'bun:test';
import http from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { Database, FinancialTransactionRow, VisionGoalRow } from '../../src/types/supabase.js';
import type { SupabaseClient } from '@supabase/supabase-js';
import handler from '../mcp.js';
import { isValidBearerToken, verifyMcpRequestAuth } from './auth.js';
import { brlToCents, centsToBrl, formatBrl } from './format.js';
import { registerVisionTools } from './tools.js';

const normalizeSpaces = (value: string) => value.replace(/\u00A0/g, ' ');

const ORIGINAL_MCP_TOKEN = process.env.MCP_API_TOKEN;

afterEach(() => {
  if (ORIGINAL_MCP_TOKEN === undefined) {
    delete process.env.MCP_API_TOKEN;
  } else {
    process.env.MCP_API_TOKEN = ORIGINAL_MCP_TOKEN;
  }
});

describe('MCP format helpers', () => {
  it('converts BRL to integer cents safely', () => {
    expect(brlToCents(450.5)).toBe(45050);
    expect(brlToCents(19.99)).toBe(1999);
    expect(brlToCents(0.1 + 0.2)).toBe(30);
    expect(brlToCents(0)).toBe(0);
    expect(brlToCents(-0)).toBe(0);
    expect(() => brlToCents(Number.NaN)).toThrow();
    expect(() => brlToCents(Number.POSITIVE_INFINITY)).toThrow();
  });

  it('converts integer cents back to BRL and pt-BR currency string', () => {
    expect(centsToBrl(45050)).toBe(450.5);
    expect(centsToBrl(1999)).toBe(19.99);
    expect(centsToBrl(0)).toBe(0);
    expect(normalizeSpaces(formatBrl(45050))).toBe('R$ 450,50');
    expect(normalizeSpaces(formatBrl(1250000))).toBe('R$ 12.500,00');
    expect(normalizeSpaces(formatBrl(-12505))).toBe('-R$ 125,05');
  });
});

describe('MCP Bearer authentication', () => {
  it('validates tokens with equal-length timingSafeEqual check', () => {
    const secret = 'vision-super-secret-token-2027';
    expect(isValidBearerToken(`Bearer ${secret}`, secret)).toBe(true);
    expect(isValidBearerToken(`bearer ${secret}`, secret)).toBe(true);
    expect(isValidBearerToken(`Bearer wrong`, secret)).toBe(false);
    expect(isValidBearerToken(`Bearer ${'x'.repeat(secret.length)}`, secret)).toBe(false);
    expect(isValidBearerToken(undefined, secret)).toBe(false);
    expect(isValidBearerToken(secret, secret)).toBe(false);
    expect(isValidBearerToken(`Bearer ${secret} extra`, secret)).toBe(false);
    expect(isValidBearerToken(`Bearer ${secret}`, '')).toBe(false);
  });

  it('returns 500 if MCP_API_TOKEN is missing and 401 when header is invalid', () => {
    delete process.env.MCP_API_TOKEN;
    expect(verifyMcpRequestAuth({ headers: {} })).toMatchObject({ ok: false, status: 500 });

    process.env.MCP_API_TOKEN = 'expected-token';
    expect(verifyMcpRequestAuth({ headers: {} })).toMatchObject({ ok: false, status: 401 });
    expect(
      verifyMcpRequestAuth({ headers: { authorization: 'Bearer wrong-token' } }),
    ).toMatchObject({ ok: false, status: 401 });
    expect(
      verifyMcpRequestAuth({ headers: { authorization: 'Bearer expected-token' } }),
    ).toEqual({ ok: true });
  });
});

interface MockCallLog {
  rpcCalls: Array<{ fn: string; args: Record<string, unknown> }>;
  goalInserts: Array<Record<string, unknown>>;
  goalUpdates: Array<{ patch: Record<string, unknown>; id: string }>;
  lastTxFilters: Array<[string, ...unknown[]]>;
  lastGoalsEq: Array<[string, unknown]>;
}

function createMockSupabase() {
  const userId = '11111111-1111-4111-8111-111111111111';
  const goalId = '22222222-2222-4222-8222-222222222222';
  const txId = '33333333-3333-4333-8333-333333333333';

  const goals: VisionGoalRow[] = [
    {
      id: goalId,
      user_id: userId,
      title: 'Reserva de Emergência',
      goal_type: 'financeiro',
      category: 'reserva',
      priority: 'alta',
      target_amount_cents: 1_000_000,
      current_amount_cents: 250_000,
      target_count: 1,
      current_count: 0,
      unit_label: null,
      completed_at: null,
      checklist_items: [],
      target_date: '2027-12',
      cover_image_path: null,
      motivation_note: 'Seis meses de custo fixo',
      milestones: [25, 50, 75, 100],
      archived: false,
      created_at: '2027-01-01T00:00:00.000Z',
      updated_at: '2027-01-01T00:00:00.000Z',
    },
    {
      id: '44444444-4444-4444-8444-444444444444',
      user_id: userId,
      title: 'Meta Arquivada',
      goal_type: 'financeiro',
      category: 'outro',
      priority: 'baixa',
      target_amount_cents: 500_000,
      current_amount_cents: 600_000,
      target_count: 1,
      current_count: 0,
      unit_label: null,
      completed_at: null,
      checklist_items: [],
      target_date: '2027-06',
      cover_image_path: null,
      motivation_note: null,
      milestones: [25, 50, 75, 100],
      archived: true,
      created_at: '2027-01-02T00:00:00.000Z',
      updated_at: '2027-01-02T00:00:00.000Z',
    },
    {
      id: '55555555-5555-4555-8555-555555555555',
      user_id: userId,
      title: 'Viagem',
      goal_type: 'financeiro',
      category: 'viagem',
      priority: 'media',
      target_amount_cents: 500_000,
      current_amount_cents: 650_000, // Over-funded by 150_000 cents
      target_count: 1,
      current_count: 0,
      unit_label: null,
      completed_at: null,
      checklist_items: [],
      target_date: '2027-09',
      cover_image_path: null,
      motivation_note: null,
      milestones: [25, 50, 75, 100],
      archived: false,
      created_at: '2027-01-03T00:00:00.000Z',
      updated_at: '2027-01-03T00:00:00.000Z',
    },
  ];

  const transactions: FinancialTransactionRow[] = [
    {
      id: txId,
      user_id: userId,
      type: 'entrada',
      amount_cents: 1_000_000,
      date: '2027-12-05',
      description: 'Salário',
      category: 'renda',
      goal_id: null,
      created_at: '2027-12-05T12:00:00.000Z',
    },
    {
      id: '66666666-6666-4666-8666-666666666666',
      user_id: userId,
      type: 'saida_fixa',
      amount_cents: 300_000,
      date: '2027-12-10',
      description: 'Aluguel',
      category: 'moradia',
      goal_id: null,
      created_at: '2027-12-10T12:00:00.000Z',
    },
    {
      id: '77777777-7777-4777-8777-777777777777',
      user_id: userId,
      type: 'saida_variavel',
      amount_cents: 150_050,
      date: '2027-12-12',
      description: 'Mercado',
      category: 'alimentacao',
      goal_id: null,
      created_at: '2027-12-12T12:00:00.000Z',
    },
    {
      id: '88888888-8888-4888-8888-888888888888',
      user_id: userId,
      type: 'aporte_meta',
      amount_cents: 200_000,
      date: '2027-12-15',
      description: 'Aporte Reserva',
      category: 'aporte',
      goal_id: goalId,
      created_at: '2027-12-15T12:00:00.000Z',
    },
  ];

  const log: MockCallLog = {
    rpcCalls: [],
    goalInserts: [],
    goalUpdates: [],
    lastTxFilters: [],
    lastGoalsEq: [],
  };
  let insertSeq = 0;

  const client = {
    from(table: string) {
      if (table === 'vision_goals') {
        let includeArchived = true;
        let mode: 'select' | 'insert' | 'update' = 'select';
        let insertedRow: VisionGoalRow | null = null;
        let updatePatch: Record<string, unknown> = {};
        let targetId: string | null = null;

        const builder = {
          select() {
            return builder;
          },
          order() {
            return builder;
          },
          eq(column: string, value: unknown) {
            log.lastGoalsEq.push([column, value]);
            if (column === 'archived' && value === false) {
              includeArchived = false;
            }
            if (column === 'id' && typeof value === 'string') {
              targetId = value;
              if (mode === 'update') {
                log.goalUpdates.push({ patch: updatePatch, id: value });
              }
            }
            return builder;
          },
          insert(payload: Record<string, unknown>) {
            mode = 'insert';
            insertSeq += 1;
            const seqHex = String(insertSeq).padStart(12, '0');
            log.goalInserts.push(payload);
            insertedRow = {
              id: `99999999-9999-4999-8999-${seqHex}`,
              user_id: String(payload.user_id ?? userId),
              title: String(payload.title),
              goal_type: (payload.goal_type as VisionGoalRow['goal_type']) ?? 'financeiro',
              category: payload.category as VisionGoalRow['category'],
              priority: payload.priority as VisionGoalRow['priority'],
              target_amount_cents: Number(payload.target_amount_cents ?? 0),
              current_amount_cents: Number(payload.current_amount_cents ?? 0),
              target_count: Number(payload.target_count ?? 1),
              current_count: Number(payload.current_count ?? 0),
              unit_label: (payload.unit_label as string | null) ?? null,
              completed_at: (payload.completed_at as string | null) ?? null,
              checklist_items:
                (payload.checklist_items as VisionGoalRow['checklist_items']) ?? [],
              target_date: String(payload.target_date),
              cover_image_path: null,
              motivation_note: (payload.motivation_note as string | null) ?? null,
              milestones: [25, 50, 75, 100],
              archived: Boolean(payload.archived ?? false),
              created_at: '2027-01-10T00:00:00.000Z',
              updated_at: '2027-01-10T00:00:00.000Z',
            };
            goals.push(insertedRow);
            return builder;
          },
          update(patch: Record<string, unknown>) {
            mode = 'update';
            updatePatch = patch;
            return builder;
          },
          async single() {
            if (mode === 'insert' && insertedRow) {
              return { data: insertedRow, error: null };
            }
            return { data: null, error: { message: 'not found' } };
          },
          async maybeSingle() {
            const existing = goals.find((g) => g.id === targetId);
            if (!existing) {
              return { data: null, error: null };
            }
            if (mode === 'update') {
              Object.assign(existing, updatePatch);
              return { data: { ...existing }, error: null };
            }
            return { data: { ...existing }, error: null };
          },
          then(resolve: (value: { data: VisionGoalRow[]; error: null }) => unknown) {
            const rows = includeArchived ? goals : goals.filter((g) => !g.archived);
            return Promise.resolve({ data: rows, error: null }).then(resolve);
          },
        };
        return builder;
      }

      // financial_transactions
      log.lastTxFilters = [];
      let gteDate: string | null = null;
      let ltDate: string | null = null;
      let filterType: string | null = null;
      let filterGoalId: string | null = null;
      let limitCount = transactions.length;

      const builder = {
        select() {
          return builder;
        },
        order() {
          return builder;
        },
        limit(n: number) {
          limitCount = n;
          log.lastTxFilters.push(['limit', n]);
          return builder;
        },
        gte(col: string, val: string) {
          log.lastTxFilters.push(['gte', col, val]);
          if (col === 'date') gteDate = val;
          return builder;
        },
        lt(col: string, val: string) {
          log.lastTxFilters.push(['lt', col, val]);
          if (col === 'date') ltDate = val;
          return builder;
        },
        eq(col: string, val: string) {
          log.lastTxFilters.push(['eq', col, val]);
          if (col === 'type') filterType = val;
          if (col === 'goal_id') filterGoalId = val;
          return builder;
        },
        then(resolve: (value: { data: FinancialTransactionRow[]; error: null }) => unknown) {
          const rows = transactions
            .filter((tx) => (gteDate ? tx.date >= gteDate : true))
            .filter((tx) => (ltDate ? tx.date < ltDate : true))
            .filter((tx) => (filterType ? tx.type === filterType : true))
            .filter((tx) => (filterGoalId ? tx.goal_id === filterGoalId : true))
            .slice(0, limitCount);
          return Promise.resolve({ data: rows, error: null }).then(resolve);
        },
      };
      return builder;
    },
    async rpc(fn: string, args: Record<string, unknown>) {
      log.rpcCalls.push({ fn, args });
      if (fn === 'create_transaction_atomic') {
        const row: FinancialTransactionRow = {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          user_id: userId,
          type: args.p_type as FinancialTransactionRow['type'],
          amount_cents: Number(args.p_amount_cents),
          date: String(args.p_date),
          description: String(args.p_description),
          category: String(args.p_category),
          goal_id: (args.p_goal_id as string | null) ?? null,
          created_at: '2027-12-20T12:00:00.000Z',
        };
        return { data: row, error: null };
      }
      if (fn === 'delete_transaction_atomic') {
        const exists = transactions.some((tx) => tx.id === args.p_transaction_id);
        return { data: exists, error: null };
      }
      return { data: null, error: { message: `Unexpected RPC ${fn}` } };
    },
  } as unknown as SupabaseClient<Database>;

  return { client, userId, goalId, txId, log };
}

async function createConnectedClient(mock: ReturnType<typeof createMockSupabase>) {
  const server = new McpServer({ name: 'vision-test', version: '1.0.0' });
  registerVisionTools(server, async () => ({
    supabase: mock.client,
    userId: mock.userId,
  }));

  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

  return {
    client,
    close: async () => {
      await Promise.all([client.close(), server.close()]);
    },
  };
}

describe('MCP Vision tools', () => {
  it('registers all 7 expected tools with valid JSON schemas', async () => {
    const mock = createMockSupabase();
    const { client, close } = await createConnectedClient(mock);
    try {
      const result = await client.listTools();
      const names = result.tools.map((t) => t.name).sort();
      expect(names).toEqual([
        'add_transaction',
        'create_goal',
        'delete_transaction',
        'get_month_summary',
        'list_goals',
        'list_transactions',
        'update_goal',
      ]);
    } finally {
      await close();
    }
  });

  it('lists, creates and updates goals converting BRL to integer cents', async () => {
    const mock = createMockSupabase();
    const { client, close } = await createConnectedClient(mock);
    try {
      const activeList = await client.callTool({ name: 'list_goals', arguments: {} });
      const activePayload = JSON.parse(
        (activeList.content as Array<{ text: string }>)[0]!.text,
      );
      expect(activePayload.count).toBe(2);
      expect(activePayload.goals[0].target_amount_brl).toBe(10000);
      expect(normalizeSpaces(activePayload.goals[0].current_amount_formatted)).toBe(
        'R$ 2.500,00',
      );
      expect(activePayload.goals[0].progress_percent).toBe(25);

      const allList = await client.callTool({
        name: 'list_goals',
        arguments: { include_archived: true },
      });
      const allPayload = JSON.parse(
        (allList.content as Array<{ text: string }>)[0]!.text,
      );
      expect(allPayload.count).toBe(3);

      const created = await client.callTool({
        name: 'create_goal',
        arguments: {
          title: 'Carro novo',
          category: 'mobilidade',
          priority: 'alta',
          target_amount_brl: 45000.5,
          target_date: '2027-11',
          motivation_note: 'À vista',
        },
      });
      const createdPayload = JSON.parse(
        (created.content as Array<{ text: string }>)[0]!.text,
      );
      expect(createdPayload.goal.target_amount_cents).toBe(4500050);
      expect(normalizeSpaces(createdPayload.goal.target_amount_formatted)).toBe(
        'R$ 45.000,50',
      );
      expect(mock.log.goalInserts[0]?.user_id).toBe(mock.userId);

      const updated = await client.callTool({
        name: 'update_goal',
        arguments: {
          goal_id: mock.goalId,
          target_amount_brl: 12000.75,
          archived: true,
        },
      });
      const updatedPayload = JSON.parse(
        (updated.content as Array<{ text: string }>)[0]!.text,
      );
      expect(updatedPayload.updated).toBe(true);
      expect(mock.log.goalUpdates[0]?.patch.target_amount_cents).toBe(1200075);
      expect(mock.log.goalUpdates[0]?.patch.archived).toBe(true);

      const emptyUpdate = await client.callTool({
        name: 'update_goal',
        arguments: { goal_id: mock.goalId },
      });
      expect(emptyUpdate.isError).toBe(true);
    } finally {
      await close();
    }
  });

  it('adds and deletes transactions exclusively via atomic RPCs and validates inputs', async () => {
    const mock = createMockSupabase();
    const { client, close } = await createConnectedClient(mock);
    try {
      const added = await client.callTool({
        name: 'add_transaction',
        arguments: {
          type: 'aporte_meta',
          amount_brl: 450.5,
          date: '2027-05-15',
          description: 'Aporte mensal',
          goal_id: mock.goalId,
        },
      });
      expect(added.isError).toBeFalsy();
      const addedPayload = JSON.parse(
        (added.content as Array<{ text: string }>)[0]!.text,
      );
      expect(addedPayload.transaction.amount_cents).toBe(45050);
      expect(normalizeSpaces(addedPayload.transaction.amount_formatted)).toBe('R$ 450,50');
      expect(mock.log.rpcCalls[0]).toEqual({
        fn: 'create_transaction_atomic',
        args: {
          p_type: 'aporte_meta',
          p_amount_cents: 45050,
          p_date: '2027-05-15',
          p_description: 'Aporte mensal',
          p_category: 'geral',
          p_goal_id: mock.goalId,
        },
      });

      const mismatch = await client.callTool({
        name: 'add_transaction',
        arguments: {
          type: 'saida_variavel',
          amount_brl: 50,
          date: '2027-05-15',
          description: 'Café',
          goal_id: mock.goalId,
        },
      });
      expect(mismatch.isError).toBe(true);

      const invalidDate = await client.callTool({
        name: 'add_transaction',
        arguments: {
          type: 'entrada',
          amount_brl: 100,
          date: '2027-02-31',
          description: 'Inválido',
        },
      });
      expect(invalidDate.isError).toBe(true);

      const subCent = await client.callTool({
        name: 'add_transaction',
        arguments: {
          type: 'entrada',
          amount_brl: 0.001,
          date: '2027-05-15',
          description: 'Sub-centavo',
        },
      });
      expect(subCent.isError).toBe(true);

      const deleted = await client.callTool({
        name: 'delete_transaction',
        arguments: { transaction_id: mock.txId },
      });
      expect(deleted.isError).toBeFalsy();
      expect(mock.log.rpcCalls[1]).toEqual({
        fn: 'delete_transaction_atomic',
        args: { p_transaction_id: mock.txId },
      });

      const missing = await client.callTool({
        name: 'delete_transaction',
        arguments: { transaction_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' },
      });
      expect(missing.isError).toBe(true);
    } finally {
      await close();
    }
  });

  it('lists transactions with month rollover filter and computes month summary accurately', async () => {
    const mock = createMockSupabase();
    const { client, close } = await createConnectedClient(mock);
    try {
      const listed = await client.callTool({
        name: 'list_transactions',
        arguments: { month: '2027-12', type: 'aporte_meta', limit: 20 },
      });
      const listedPayload = JSON.parse(
        (listed.content as Array<{ text: string }>)[0]!.text,
      );
      expect(listedPayload.count).toBe(1);
      expect(mock.log.lastTxFilters).toContainEqual(['gte', 'date', '2027-12-01']);
      expect(mock.log.lastTxFilters).toContainEqual(['lt', 'date', '2028-01-01']);

      const summary = await client.callTool({
        name: 'get_month_summary',
        arguments: { month: '2027-12' },
      });
      const payload = JSON.parse(
        (summary.content as Array<{ text: string }>)[0]!.text,
      );
      // 10.000,00 - 3.000,00 - 1.500,50 - 2.000,00 = 3.499,50 (349950 cents)
      expect(payload.cashflow.entrada_cents).toBe(1_000_000);
      expect(payload.cashflow.saida_fixa_cents).toBe(300_000);
      expect(payload.cashflow.saida_variavel_cents).toBe(150_050);
      expect(payload.cashflow.aporte_meta_cents).toBe(200_000);
      expect(payload.cashflow.saldo_liquido_cents).toBe(349_950);
      expect(normalizeSpaces(payload.cashflow.saldo_liquido_formatted)).toBe('R$ 3.499,50');

      // Active goals: Reserva (250k/1000k, remaining 750k) + Viagem (650k/500k, remaining 0)
      // Total target = 1.500k, total current = 900k, capped funded = 750k => 50.0%
      expect(payload.goals_summary.active_goals_count).toBe(2);
      expect(payload.goals_summary.completed_goals_count).toBe(1);
      expect(payload.goals_summary.total_target_cents).toBe(1_500_000);
      expect(payload.goals_summary.total_current_cents).toBe(900_000);
      expect(payload.goals_summary.overall_progress_percent).toBe(50);
    } finally {
      await close();
    }
  });

  it('supports contador, marco (checklist), and wishlist without price across tools and summary', async () => {
    const mock = createMockSupabase();
    const { client, close } = await createConnectedClient(mock);
    try {
      // 1. Create contador goal (non-financial: target_amount_cents must be forced to 0)
      const counterRes = await client.callTool({
        name: 'create_goal',
        arguments: {
          title: 'Ler 4 livros',
          goal_type: 'contador',
          category: 'educacao',
          priority: 'alta',
          target_amount_brl: 999,
          target_count: 4,
          current_count: 1,
          unit_label: 'livros',
          target_date: '2027-12',
        },
      });
      const counterPayload = JSON.parse(
        (counterRes.content as Array<{ text: string }>)[0]!.text,
      );
      expect(counterPayload.goal.goal_type).toBe('contador');
      expect(counterPayload.goal.target_amount_cents).toBe(0);
      expect(counterPayload.goal.progress_percent).toBe(25);
      expect(counterPayload.goal.is_completed).toBe(false);

      // Update counter to reach target => auto-fills completed_at
      const counterDoneRes = await client.callTool({
        name: 'update_goal',
        arguments: {
          goal_id: counterPayload.goal.id,
          current_count: 4,
        },
      });
      const counterDonePayload = JSON.parse(
        (counterDoneRes.content as Array<{ text: string }>)[0]!.text,
      );
      expect(counterDonePayload.goal.progress_percent).toBe(100);
      expect(counterDonePayload.goal.is_completed).toBe(true);
      expect(typeof counterDonePayload.goal.completed_at).toBe('string');

      // 2. Create marco goal with checklist (partially done)
      const marcoRes = await client.callTool({
        name: 'create_goal',
        arguments: {
          title: 'Lançar projeto',
          goal_type: 'marco',
          category: 'negocios',
          priority: 'alta',
          target_date: '2027-10',
          checklist_items: [
            { id: 's1', label: 'Escopo', done: true },
            { id: 's2', label: 'Primeira entrega', done: false },
          ],
        },
      });
      const marcoPayload = JSON.parse(
        (marcoRes.content as Array<{ text: string }>)[0]!.text,
      );
      expect(marcoPayload.goal.goal_type).toBe('marco');
      expect(marcoPayload.goal.progress_percent).toBe(50);
      expect(marcoPayload.goal.is_completed).toBe(false);

      // Check summary right now:
      // Existing active financial goals: Reserva (250k/1000k) + Viagem (650k/500k, completed)
      // New active non-financial goals: contador (completed) + marco (50%, incomplete)
      const summaryMid = await client.callTool({
        name: 'get_month_summary',
        arguments: { month: '2027-12' },
      });
      const summaryMidPayload = JSON.parse(
        (summaryMid.content as Array<{ text: string }>)[0]!.text,
      );
      expect(summaryMidPayload.goals_summary.active_goals_count).toBe(4);
      expect(summaryMidPayload.goals_summary.financial_goals_count).toBe(2);
      expect(summaryMidPayload.goals_summary.non_financial_goals_count).toBe(2);
      // Only Viagem + completed contador => 2 (incomplete marco must NOT be counted!)
      expect(summaryMidPayload.goals_summary.completed_goals_count).toBe(2);
      // Financial totals must stay untouched
      expect(summaryMidPayload.goals_summary.total_target_cents).toBe(1_500_000);
      expect(summaryMidPayload.goals_summary.total_current_cents).toBe(900_000);
      expect(summaryMidPayload.goals_summary.overall_progress_percent).toBe(50);

      // Complete all checklist items => auto-fills completed_at
      const marcoDoneRes = await client.callTool({
        name: 'update_goal',
        arguments: {
          goal_id: marcoPayload.goal.id,
          checklist_items: [
            { id: 's1', label: 'Escopo', done: true },
            { id: 's2', label: 'Primeira entrega', done: true },
          ],
        },
      });
      const marcoDonePayload = JSON.parse(
        (marcoDoneRes.content as Array<{ text: string }>)[0]!.text,
      );
      expect(marcoDonePayload.goal.progress_percent).toBe(100);
      expect(marcoDonePayload.goal.is_completed).toBe(true);
      expect(typeof marcoDonePayload.goal.completed_at).toBe('string');

      // 3. Create wishlist without price => NOT completed until completed_at is set
      const wishRes = await client.callTool({
        name: 'create_goal',
        arguments: {
          title: 'Relógio vintage',
          category: 'wishlist',
          priority: 'baixa',
          target_amount_brl: 0,
          target_date: '2027-12',
        },
      });
      const wishPayload = JSON.parse(
        (wishRes.content as Array<{ text: string }>)[0]!.text,
      );
      expect(wishPayload.goal.goal_type).toBe('financeiro');
      expect(wishPayload.goal.target_amount_cents).toBe(0);
      expect(wishPayload.goal.is_completed).toBe(false);
      expect(wishPayload.goal.progress_percent).toBe(0);
    } finally {
      await close();
    }
  });
});

function decorateVercelResponse(res: http.ServerResponse): VercelResponse {
  const vRes = res as VercelResponse;
  vRes.status = (code: number) => {
    res.statusCode = code;
    return vRes;
  };
  vRes.json = (body: unknown) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(body));
    return vRes;
  };
  vRes.send = (body: unknown) => {
    res.end(typeof body === 'string' ? body : JSON.stringify(body));
    return vRes;
  };
  vRes.redirect = () => vRes;
  return vRes;
}

describe('HTTP endpoint /api/mcp', () => {
  it('enforces 401 without token, 405 for non-POST, and serves tools/list over Streamable HTTP', async () => {
    process.env.MCP_API_TOKEN = 'test-http-secret-token';

    const server = http.createServer(async (req, res) => {
      const vReq = req as VercelRequest;
      vReq.query = {};
      vReq.cookies = {};
      await handler(vReq, decorateVercelResponse(res));
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Failed to start test HTTP server');
    }
    const url = `http://127.0.0.1:${address.port}/api/mcp`;

    try {
      const unauthGet = await fetch(url);
      expect(unauthGet.status).toBe(401);
      expect(unauthGet.headers.get('www-authenticate')).toBe('Bearer');

      const unauthPost = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
      });
      expect(unauthPost.status).toBe(401);

      const getWithToken = await fetch(url, {
        method: 'GET',
        headers: {
          Authorization: 'Bearer test-http-secret-token',
        },
      });
      expect(getWithToken.status).toBe(405);
      expect(getWithToken.headers.get('allow')).toBe('POST');

      const toolsListRes = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer test-http-secret-token',
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/list',
          params: {},
        }),
      });
      expect(toolsListRes.status).toBe(200);
      const body = (await toolsListRes.json()) as {
        result: { tools: Array<{ name: string; inputSchema: Record<string, unknown> }> };
      };
      expect(body.result.tools.map((t) => t.name).sort()).toEqual([
        'add_transaction',
        'create_goal',
        'delete_transaction',
        'get_month_summary',
        'list_goals',
        'list_transactions',
        'update_goal',
      ]);
      const addTxSchema = body.result.tools.find((t) => t.name === 'add_transaction')?.inputSchema;
      expect(addTxSchema?.type).toBe('object');
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
    }
  });
});
