/**
 * Vision — MCP Server Tool Definitions
 * Author: saulgabriel
 *
 * Registers the 7 Vision financial tools with strict Zod schemas.
 * All mutations on transactions go exclusively through the security-invoker
 * atomic RPCs (`create_transaction_atomic` and `delete_transaction_atomic`).
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import type {
  FinancialTransactionRow,
  VisionGoalRow,
  VisionGoalUpdate,
} from '../../src/types/supabase.js';
import type { AuthenticatedSupabaseContext } from './auth.js';
import { brlToCents, centsToBrl, formatBrl } from './format.js';

export const GOAL_CATEGORIES = [
  'patrimonio',
  'reserva',
  'moradia',
  'viagem',
  'educacao',
  'mobilidade',
  'experiencia',
  'outro',
] as const;

export const GOAL_PRIORITIES = ['alta', 'media', 'baixa'] as const;

export const TRANSACTION_TYPES = [
  'entrada',
  'saida_fixa',
  'saida_variavel',
  'aporte_meta',
] as const;

const DEFAULT_MILESTONES = [25, 50, 75, 100] as const;

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function getMonthDateRange(yearMonth: string): { start: string; nextMonthStart: string } {
  const [year, month] = yearMonth.split('-').map(Number) as [number, number];
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  return {
    start: `${yearMonth}-01`,
    nextMonthStart: `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`,
  };
}

function toSafeCents(value: number | string | null | undefined): number {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) {
    return 0;
  }
  const rounded = Math.round(numeric);
  return rounded === 0 ? 0 : rounded;
}

function jsonResult(payload: unknown): CallToolResult {
  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

function errorResult(message: string): CallToolResult {
  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: message,
      },
    ],
  };
}

function extractErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

function formatGoalOutput(row: VisionGoalRow) {
  const targetCents = Math.max(0, toSafeCents(row.target_amount_cents));
  const currentCents = Math.max(0, toSafeCents(row.current_amount_cents));
  const progressPercent =
    targetCents > 0
      ? Math.min(100, Math.max(0, Number(((currentCents / targetCents) * 100).toFixed(2))))
      : 0;

  return {
    id: row.id,
    title: row.title,
    category: row.category,
    priority: row.priority,
    target_amount_cents: targetCents,
    target_amount_brl: centsToBrl(targetCents),
    target_amount_formatted: formatBrl(targetCents),
    current_amount_cents: currentCents,
    current_amount_brl: centsToBrl(currentCents),
    current_amount_formatted: formatBrl(currentCents),
    progress_percent: progressPercent,
    target_date: row.target_date,
    motivation_note: row.motivation_note ?? null,
    archived: row.archived,
  };
}

function formatTransactionOutput(row: FinancialTransactionRow) {
  const amountCents = toSafeCents(row.amount_cents);
  return {
    id: row.id,
    type: row.type,
    amount_cents: amountCents,
    amount_brl: centsToBrl(amountCents),
    amount_formatted: formatBrl(amountCents),
    date: row.date,
    month: row.date.slice(0, 7),
    description: row.description,
    category: row.category,
    goal_id: row.goal_id ?? null,
    created_at: row.created_at,
  };
}

const yearMonthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Formato esperado: YYYY-MM (ex.: 2027-06).');

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato esperado: YYYY-MM-DD (ex.: 2027-06-15).')
  .refine(isValidIsoDate, 'Data de calendário inválida.');

const uuidSchema = z.string().uuid('Informe um UUID válido.');

const nonNegativeBrlSchema = z
  .number()
  .finite('O valor deve ser um número finito.')
  .min(0, 'O valor deve ser maior ou igual a zero.');

const positiveBrlSchema = z
  .number()
  .finite('O valor deve ser um número finito.')
  .gt(0, 'O valor deve ser maior que zero.')
  .refine(
    (value) => brlToCents(value) > 0,
    'O valor convertido em centavos deve ser maior que zero (mínimo R$ 0,01).',
  );

export type SupabaseContextProvider = () => Promise<AuthenticatedSupabaseContext>;

/**
 * Registers all 7 Vision MCP tools on the given `McpServer` instance.
 */
export function registerVisionTools(
  server: McpServer,
  getSupabaseContext: SupabaseContextProvider,
): void {
  // 1. list_goals
  server.registerTool(
    'list_goals',
    {
      description:
        'Lista as metas financeiras do Vision Board. Por padrão retorna apenas metas ativas (não arquivadas).',
      inputSchema: {
        include_archived: z
          .boolean()
          .default(false)
          .describe('Se true, inclui também metas arquivadas (default: false).'),
      },
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ include_archived }) => {
      try {
        const { supabase } = await getSupabaseContext();
        let query = supabase
          .from('vision_goals')
          .select('*')
          .order('created_at', { ascending: true });

        if (!include_archived) {
          query = query.eq('archived', false);
        }

        const { data, error } = await query;
        if (error) {
          return errorResult(`Falha ao listar metas: ${error.message}`);
        }

        const goals = (data ?? []).map(formatGoalOutput);
        return jsonResult({
          count: goals.length,
          include_archived: include_archived ?? false,
          goals,
        });
      } catch (error) {
        return errorResult(`Erro ao listar metas: ${extractErrorMessage(error)}`);
      }
    },
  );

  // 2. create_goal
  server.registerTool(
    'create_goal',
    {
      description:
        'Cria uma nova meta financeira no Vision Board. Recebe target_amount_brl em reais e converte para centavos inteiros.',
      inputSchema: {
        title: z
          .string()
          .trim()
          .min(1, 'O título da meta é obrigatório.')
          .describe('Título curto da meta.'),
        category: z.enum(GOAL_CATEGORIES).describe('Categoria da meta.'),
        priority: z.enum(GOAL_PRIORITIES).describe('Prioridade da meta.'),
        target_amount_brl: nonNegativeBrlSchema.describe(
          'Valor alvo em reais (ex.: 15000.5 para R$ 15.000,50).',
        ),
        target_date: yearMonthSchema.describe('Mês alvo no formato YYYY-MM (ex.: 2027-12).'),
        motivation_note: z
          .string()
          .trim()
          .optional()
          .describe('Nota opcional explicando o propósito da meta.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async ({ title, category, priority, target_amount_brl, target_date, motivation_note }) => {
      try {
        const { supabase, userId } = await getSupabaseContext();
        const targetAmountCents = brlToCents(target_amount_brl);

        const { data, error } = await supabase
          .from('vision_goals')
          .insert({
            user_id: userId,
            title: title.trim(),
            category,
            priority,
            target_amount_cents: targetAmountCents,
            current_amount_cents: 0,
            target_date,
            motivation_note: motivation_note?.trim() || null,
            milestones: [...DEFAULT_MILESTONES],
            archived: false,
          })
          .select('*')
          .single();

        if (error || !data) {
          return errorResult(`Falha ao criar meta: ${error?.message ?? 'resposta vazia'}`);
        }

        return jsonResult({
          created: true,
          goal: formatGoalOutput(data),
        });
      } catch (error) {
        return errorResult(`Erro ao criar meta: ${extractErrorMessage(error)}`);
      }
    },
  );

  // 3. update_goal
  server.registerTool(
    'update_goal',
    {
      description:
        'Atualiza campos de uma meta financeira existente (título, categoria, prioridade, valor alvo, prazo, nota ou arquivamento). Para alterar o saldo acumulado, use add_transaction/delete_transaction.',
      inputSchema: {
        goal_id: uuidSchema.describe('UUID da meta a ser atualizada.'),
        title: z.string().trim().min(1, 'O título não pode ser vazio.').optional(),
        category: z.enum(GOAL_CATEGORIES).optional(),
        priority: z.enum(GOAL_PRIORITIES).optional(),
        target_amount_brl: nonNegativeBrlSchema
          .optional()
          .describe('Novo valor alvo em reais (>= 0).'),
        target_date: yearMonthSchema
          .optional()
          .describe('Novo mês alvo no formato YYYY-MM.'),
        motivation_note: z
          .string()
          .trim()
          .nullable()
          .optional()
          .describe('Nova nota de motivação (ou null para limpar).'),
        archived: z.boolean().optional().describe('Define se a meta está arquivada.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({
      goal_id,
      title,
      category,
      priority,
      target_amount_brl,
      target_date,
      motivation_note,
      archived,
    }) => {
      try {
        const patch: VisionGoalUpdate = {};

        if (title !== undefined) patch.title = title.trim();
        if (category !== undefined) patch.category = category;
        if (priority !== undefined) patch.priority = priority;
        if (target_amount_brl !== undefined) {
          patch.target_amount_cents = brlToCents(target_amount_brl);
        }
        if (target_date !== undefined) patch.target_date = target_date;
        if (motivation_note !== undefined) {
          patch.motivation_note = motivation_note === null ? null : motivation_note.trim() || null;
        }
        if (archived !== undefined) patch.archived = archived;

        if (Object.keys(patch).length === 0) {
          return errorResult('Informe pelo menos um campo para atualizar na meta.');
        }

        const { supabase } = await getSupabaseContext();
        const { data, error } = await supabase
          .from('vision_goals')
          .update(patch)
          .eq('id', goal_id)
          .select('*')
          .maybeSingle();

        if (error) {
          return errorResult(`Falha ao atualizar meta: ${error.message}`);
        }
        if (!data) {
          return errorResult(`Meta não encontrada para o ID ${goal_id}.`);
        }

        return jsonResult({
          updated: true,
          goal: formatGoalOutput(data),
        });
      } catch (error) {
        return errorResult(`Erro ao atualizar meta: ${extractErrorMessage(error)}`);
      }
    },
  );

  // 4. add_transaction
  server.registerTool(
    'add_transaction',
    {
      description:
        'Registra uma transação financeira usando exclusivamente a RPC atômica create_transaction_atomic. Quando type = "aporte_meta" e goal_id é informado, incrementa o saldo da meta atomicamente.',
      inputSchema: {
        type: z.enum(TRANSACTION_TYPES).describe('Tipo do lançamento financeiro.'),
        amount_brl: positiveBrlSchema.describe(
          'Valor em reais, estritamente maior que zero (ex.: 450.5 para R$ 450,50).',
        ),
        date: isoDateSchema.describe('Data da transação no formato YYYY-MM-DD.'),
        description: z
          .string()
          .trim()
          .min(1, 'A descrição é obrigatória.')
          .describe('Descrição objetiva do lançamento.'),
        category: z
          .string()
          .trim()
          .min(1, 'A categoria não pode ser vazia.')
          .default('geral')
          .describe('Categoria do lançamento (default: "geral").'),
        goal_id: uuidSchema
          .optional()
          .describe('UUID da meta vinculada (obrigatório caso queira vincular um aporte_meta a uma meta).'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async ({ type, amount_brl, date, description, category, goal_id }) => {
      try {
        if (goal_id !== undefined && type !== 'aporte_meta') {
          return errorResult(
            'O campo goal_id só pode ser informado quando type é "aporte_meta".',
          );
        }

        const amountCents = brlToCents(amount_brl);
        const { supabase } = await getSupabaseContext();

        const { data, error } = await supabase.rpc('create_transaction_atomic', {
          p_type: type,
          p_amount_cents: amountCents,
          p_date: date,
          p_description: description.trim(),
          p_category: category.trim() || 'geral',
          p_goal_id: type === 'aporte_meta' ? (goal_id ?? null) : null,
        });

        if (error || !data) {
          return errorResult(
            `Falha ao registrar transação: ${error?.message ?? 'resposta vazia'}`,
          );
        }

        return jsonResult({
          created: true,
          transaction: formatTransactionOutput(data),
        });
      } catch (error) {
        return errorResult(`Erro ao registrar transação: ${extractErrorMessage(error)}`);
      }
    },
  );

  // 5. list_transactions
  server.registerTool(
    'list_transactions',
    {
      description:
        'Lista transações financeiras com filtros opcionais por mês (YYYY-MM), tipo e meta vinculada.',
      inputSchema: {
        month: yearMonthSchema
          .optional()
          .describe('Filtra pelo mês no formato YYYY-MM (ex.: 2027-03).'),
        type: z
          .enum(TRANSACTION_TYPES)
          .optional()
          .describe('Filtra pelo tipo de transação.'),
        goal_id: uuidSchema
          .optional()
          .describe('Filtra por UUID da meta vinculada.'),
        limit: z
          .number()
          .int('O limite deve ser um número inteiro.')
          .min(1, 'O limite mínimo é 1.')
          .max(200, 'O limite máximo é 200.')
          .default(50)
          .describe('Quantidade máxima de registros retornados (default: 50, máx: 200).'),
      },
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ month, type, goal_id, limit }) => {
      try {
        const { supabase } = await getSupabaseContext();
        const safeLimit = limit ?? 50;

        let query = supabase
          .from('financial_transactions')
          .select('*')
          .order('date', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(safeLimit);

        if (month !== undefined) {
          const { start, nextMonthStart } = getMonthDateRange(month);
          query = query.gte('date', start).lt('date', nextMonthStart);
        }
        if (type !== undefined) {
          query = query.eq('type', type);
        }
        if (goal_id !== undefined) {
          query = query.eq('goal_id', goal_id);
        }

        const { data, error } = await query;
        if (error) {
          return errorResult(`Falha ao listar transações: ${error.message}`);
        }

        const transactions = (data ?? []).map(formatTransactionOutput);
        return jsonResult({
          count: transactions.length,
          filters: {
            month: month ?? null,
            type: type ?? null,
            goal_id: goal_id ?? null,
            limit: safeLimit,
          },
          transactions,
        });
      } catch (error) {
        return errorResult(`Erro ao listar transações: ${extractErrorMessage(error)}`);
      }
    },
  );

  // 6. delete_transaction
  server.registerTool(
    'delete_transaction',
    {
      description:
        'Remove uma transação financeira usando exclusivamente a RPC atômica delete_transaction_atomic. Se for um aporte_meta vinculado, estorna o valor da meta atomicamente.',
      inputSchema: {
        transaction_id: uuidSchema.describe('UUID da transação a ser excluída.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ transaction_id }) => {
      try {
        const { supabase } = await getSupabaseContext();
        const { data, error } = await supabase.rpc('delete_transaction_atomic', {
          p_transaction_id: transaction_id,
        });

        if (error) {
          return errorResult(`Falha ao excluir transação: ${error.message}`);
        }

        if (!data) {
          return errorResult(`Transação não encontrada para o ID ${transaction_id}.`);
        }

        return jsonResult({
          deleted: true,
          transaction_id,
        });
      } catch (error) {
        return errorResult(`Erro ao excluir transação: ${extractErrorMessage(error)}`);
      }
    },
  );

  // 7. get_month_summary
  server.registerTool(
    'get_month_summary',
    {
      description:
        'Retorna o resumo financeiro do mês (entradas, saídas fixas, saídas variáveis, aportes em metas e saldo líquido) e o progresso consolidado das metas ativas.',
      inputSchema: {
        month: yearMonthSchema.describe('Mês de referência no formato YYYY-MM (ex.: 2027-03).'),
      },
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ month }) => {
      try {
        const { supabase } = await getSupabaseContext();
        const { start, nextMonthStart } = getMonthDateRange(month);

        const [txResult, goalsResult] = await Promise.all([
          supabase
            .from('financial_transactions')
            .select('type, amount_cents')
            .gte('date', start)
            .lt('date', nextMonthStart),
          supabase
            .from('vision_goals')
            .select('target_amount_cents, current_amount_cents')
            .eq('archived', false),
        ]);

        if (txResult.error) {
          return errorResult(`Falha ao consultar transações do mês: ${txResult.error.message}`);
        }
        if (goalsResult.error) {
          return errorResult(`Falha ao consultar metas ativas: ${goalsResult.error.message}`);
        }

        let entradaCents = 0;
        let saidaFixaCents = 0;
        let saidaVariavelCents = 0;
        let aporteMetaCents = 0;

        for (const row of txResult.data ?? []) {
          const amountCents = Math.max(0, toSafeCents(row.amount_cents));
          switch (row.type) {
            case 'entrada':
              entradaCents += amountCents;
              break;
            case 'saida_fixa':
              saidaFixaCents += amountCents;
              break;
            case 'saida_variavel':
              saidaVariavelCents += amountCents;
              break;
            case 'aporte_meta':
              aporteMetaCents += amountCents;
              break;
          }
        }

        const totalSaidasOperacionaisCents = saidaFixaCents + saidaVariavelCents;
        const saldoLiquidoCents =
          entradaCents - saidaFixaCents - saidaVariavelCents - aporteMetaCents;

        const activeGoals = goalsResult.data ?? [];
        let totalTargetCents = 0;
        let totalCurrentCents = 0;
        let totalRemainingCents = 0;
        let completedGoalsCount = 0;

        for (const goal of activeGoals) {
          const targetCents = Math.max(0, toSafeCents(goal.target_amount_cents));
          const currentCents = Math.max(0, toSafeCents(goal.current_amount_cents));
          totalTargetCents += targetCents;
          totalCurrentCents += currentCents;
          totalRemainingCents += Math.max(0, targetCents - currentCents);
          if (targetCents === 0 || currentCents >= targetCents) {
            completedGoalsCount += 1;
          }
        }

        // Mirrors calculateConsolidatedProgress2027 so over-funding one goal
        // does not mask deficits in another one.
        const cappedFundedCents = Math.max(0, totalTargetCents - totalRemainingCents);
        const overallProgressPercent =
          totalTargetCents > 0
            ? Number(((cappedFundedCents / totalTargetCents) * 100).toFixed(1))
            : 0;

        return jsonResult({
          month,
          transaction_count: (txResult.data ?? []).length,
          cashflow: {
            entrada_cents: entradaCents,
            entrada_brl: centsToBrl(entradaCents),
            entrada_formatted: formatBrl(entradaCents),
            saida_fixa_cents: saidaFixaCents,
            saida_fixa_brl: centsToBrl(saidaFixaCents),
            saida_fixa_formatted: formatBrl(saidaFixaCents),
            saida_variavel_cents: saidaVariavelCents,
            saida_variavel_brl: centsToBrl(saidaVariavelCents),
            saida_variavel_formatted: formatBrl(saidaVariavelCents),
            total_saidas_operacionais_cents: totalSaidasOperacionaisCents,
            total_saidas_operacionais_brl: centsToBrl(totalSaidasOperacionaisCents),
            total_saidas_operacionais_formatted: formatBrl(totalSaidasOperacionaisCents),
            aporte_meta_cents: aporteMetaCents,
            aporte_meta_brl: centsToBrl(aporteMetaCents),
            aporte_meta_formatted: formatBrl(aporteMetaCents),
            saldo_liquido_cents: saldoLiquidoCents,
            saldo_liquido_brl: centsToBrl(saldoLiquidoCents),
            saldo_liquido_formatted: formatBrl(saldoLiquidoCents),
          },
          goals_summary: {
            active_goals_count: activeGoals.length,
            completed_goals_count: completedGoalsCount,
            total_target_cents: totalTargetCents,
            total_target_brl: centsToBrl(totalTargetCents),
            total_target_formatted: formatBrl(totalTargetCents),
            total_current_cents: totalCurrentCents,
            total_current_brl: centsToBrl(totalCurrentCents),
            total_current_formatted: formatBrl(totalCurrentCents),
            total_remaining_cents: totalRemainingCents,
            total_remaining_brl: centsToBrl(totalRemainingCents),
            total_remaining_formatted: formatBrl(totalRemainingCents),
            overall_progress_percent: overallProgressPercent,
          },
        });
      } catch (error) {
        return errorResult(`Erro ao gerar resumo mensal: ${extractErrorMessage(error)}`);
      }
    },
  );
}
