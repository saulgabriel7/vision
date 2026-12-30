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
  GoalChecklistItem,
  GoalType,
} from '../../src/types/models.js';
import type {
  FinancialTransactionRow,
  VisionGoalRow,
  VisionGoalUpdate,
} from '../../src/types/supabase.js';
import type { AuthenticatedSupabaseContext } from './auth.js';
import { brlToCents, centsToBrl, formatBrl } from './format.js';

export const GOAL_TYPES = ['financeiro', 'contador', 'marco'] as const;

export const GOAL_CATEGORIES = [
  'patrimonio',
  'reserva',
  'moradia',
  'viagem',
  'educacao',
  'mobilidade',
  'experiencia',
  'saude',
  'espiritualidade',
  'negocios',
  'wishlist',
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

type GoalProgressInput = Pick<
  VisionGoalRow,
  | 'goal_type'
  | 'target_amount_cents'
  | 'current_amount_cents'
  | 'target_count'
  | 'current_count'
  | 'completed_at'
  | 'checklist_items'
>;

function resolveGoalType(value: unknown): GoalType {
  return value === 'contador' || value === 'marco' ? value : 'financeiro';
}

function normalizeChecklistItems(value: unknown): GoalChecklistItem[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter(
      (item): item is GoalChecklistItem =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as GoalChecklistItem).id === 'string' &&
        typeof (item as GoalChecklistItem).label === 'string' &&
        typeof (item as GoalChecklistItem).done === 'boolean',
    )
    .map((item) => ({ id: item.id, label: item.label, done: item.done }));
}

function computeGoalProgress(row: GoalProgressInput): {
  goalType: GoalType;
  targetCents: number;
  currentCents: number;
  targetCount: number;
  currentCount: number;
  checklistItems: GoalChecklistItem[];
  isMonetary: boolean;
  progressPercent: number;
  isCompleted: boolean;
} {
  const goalType = resolveGoalType(row.goal_type);
  const targetCents = Math.max(0, toSafeCents(row.target_amount_cents));
  const currentCents = Math.max(0, toSafeCents(row.current_amount_cents));
  const rawTargetCount = Number(row.target_count ?? 1);
  const targetCount =
    Number.isFinite(rawTargetCount) && rawTargetCount >= 1 ? Math.trunc(rawTargetCount) : 1;
  const rawCurrentCount = Number(row.current_count ?? 0);
  const currentCount =
    Number.isFinite(rawCurrentCount) && rawCurrentCount >= 0 ? Math.trunc(rawCurrentCount) : 0;
  const checklistItems = normalizeChecklistItems(row.checklist_items);
  const isMonetary = goalType === 'financeiro' && targetCents > 0;

  let progressPercent = 0;
  let isCompleted = false;

  if (goalType === 'contador') {
    progressPercent = Math.min(
      100,
      Math.max(0, Number(((currentCount / targetCount) * 100).toFixed(2))),
    );
    isCompleted = currentCount >= targetCount || Boolean(row.completed_at);
  } else if (goalType === 'marco') {
    if (checklistItems.length > 0) {
      const doneCount = checklistItems.filter((item) => item.done).length;
      progressPercent = Math.min(
        100,
        Math.max(0, Number(((doneCount / checklistItems.length) * 100).toFixed(2))),
      );
      isCompleted = doneCount === checklistItems.length;
    } else {
      isCompleted = Boolean(row.completed_at);
      progressPercent = isCompleted ? 100 : 0;
    }
  } else if (targetCents > 0) {
    progressPercent = Math.min(
      100,
      Math.max(0, Number(((currentCents / targetCents) * 100).toFixed(2))),
    );
    isCompleted = currentCents >= targetCents;
  } else {
    // financeiro sem preço (ex.: wishlist)
    isCompleted = Boolean(row.completed_at);
    progressPercent = isCompleted ? 100 : 0;
  }

  return {
    goalType,
    targetCents,
    currentCents,
    targetCount,
    currentCount,
    checklistItems,
    isMonetary,
    progressPercent,
    isCompleted,
  };
}

function formatGoalOutput(row: VisionGoalRow) {
  const progress = computeGoalProgress(row);

  return {
    id: row.id,
    title: row.title,
    goal_type: progress.goalType,
    category: row.category,
    priority: row.priority,
    target_amount_cents: progress.targetCents,
    target_amount_brl: centsToBrl(progress.targetCents),
    target_amount_formatted: formatBrl(progress.targetCents),
    current_amount_cents: progress.currentCents,
    current_amount_brl: centsToBrl(progress.currentCents),
    current_amount_formatted: formatBrl(progress.currentCents),
    target_count: progress.targetCount,
    current_count: progress.currentCount,
    unit_label: row.unit_label ?? null,
    completed_at: row.completed_at ?? null,
    checklist_items: progress.checklistItems,
    is_completed: progress.isCompleted,
    progress_percent: progress.progressPercent,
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

const checklistItemSchema = z.object({
  id: z.string().min(1, 'O ID da etapa é obrigatório.'),
  label: z.string().trim().min(1, 'O texto da etapa é obrigatório.'),
  done: z.boolean(),
});

const checklistItemsSchema = z.array(checklistItemSchema);

const isoTimestampSchema = z
  .string()
  .trim()
  .min(1, 'Informe uma data/hora ISO válida.')
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Data/hora ISO inválida.');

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
        'Lista as metas do Vision Board (financeiras, contadores/hábitos, marcos e aquisições). Por padrão retorna apenas metas ativas (não arquivadas).',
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
        'Cria uma nova meta no Vision Board (financeira em R$, contador/hábito numérico, marco com ou sem checklist, ou aquisição com/sem preço). Recebe target_amount_brl em reais e converte para centavos inteiros; metas não financeiras têm target_amount_cents zerado automaticamente.',
      inputSchema: {
        title: z
          .string()
          .trim()
          .min(1, 'O título da meta é obrigatório.')
          .describe('Título curto da meta.'),
        goal_type: z
          .enum(GOAL_TYPES)
          .default('financeiro')
          .describe('Tipo de acompanhamento da meta (default: "financeiro").'),
        category: z.enum(GOAL_CATEGORIES).describe('Categoria da meta.'),
        priority: z.enum(GOAL_PRIORITIES).describe('Prioridade da meta.'),
        target_amount_brl: nonNegativeBrlSchema
          .default(0)
          .describe(
            'Valor alvo em reais (ex.: 15000.5 para R$ 15.000,50). Opcional para aquisições sem preço e ignorado/zerado em metas não financeiras.',
          ),
        target_count: z
          .number()
          .int('A meta numérica deve ser um número inteiro.')
          .min(1, 'A meta numérica deve ser maior ou igual a 1.')
          .default(1)
          .describe('Meta numérica para metas do tipo "contador" (default: 1).'),
        current_count: z
          .number()
          .int('O progresso atual deve ser um número inteiro.')
          .min(0, 'O progresso atual deve ser maior ou igual a zero.')
          .default(0)
          .describe('Contagem inicial para metas do tipo "contador" (default: 0).'),
        unit_label: z
          .string()
          .trim()
          .nullable()
          .optional()
          .describe('Unidade opcional para contadores (ex.: "corridas", "livros").'),
        completed_at: isoTimestampSchema
          .nullable()
          .optional()
          .describe('Timestamp ISO opcional de conclusão (ou null).'),
        checklist_items: checklistItemsSchema
          .default([])
          .describe('Lista opcional de sub-etapas para metas do tipo "marco".'),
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
    async ({
      title,
      goal_type,
      category,
      priority,
      target_amount_brl,
      target_count,
      current_count,
      unit_label,
      completed_at,
      checklist_items,
      target_date,
      motivation_note,
    }) => {
      try {
        const { supabase, userId } = await getSupabaseContext();
        const effectiveGoalType = goal_type ?? 'financeiro';
        const targetAmountCents =
          effectiveGoalType === 'financeiro' ? brlToCents(target_amount_brl ?? 0) : 0;

        const { data, error } = await supabase
          .from('vision_goals')
          .insert({
            user_id: userId,
            title: title.trim(),
            goal_type: effectiveGoalType,
            category,
            priority,
            target_amount_cents: targetAmountCents,
            current_amount_cents: 0,
            target_count: Math.max(1, Math.trunc(target_count ?? 1)),
            current_count: Math.max(0, Math.trunc(current_count ?? 0)),
            unit_label: unit_label === undefined || unit_label === null ? null : unit_label.trim() || null,
            completed_at: completed_at ?? null,
            checklist_items: checklist_items ?? [],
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
        'Atualiza campos de uma meta existente (título, tipo, categoria, prioridade, valor alvo, contagem, etapas/checklist, conclusão, prazo, nota ou arquivamento). Para alterar o saldo acumulado em R$, use add_transaction/delete_transaction.',
      inputSchema: {
        goal_id: uuidSchema.describe('UUID da meta a ser atualizada.'),
        title: z.string().trim().min(1, 'O título não pode ser vazio.').optional(),
        goal_type: z.enum(GOAL_TYPES).optional().describe('Novo tipo de acompanhamento da meta.'),
        category: z.enum(GOAL_CATEGORIES).optional(),
        priority: z.enum(GOAL_PRIORITIES).optional(),
        target_amount_brl: nonNegativeBrlSchema
          .optional()
          .describe('Novo valor alvo em reais (>= 0).'),
        target_count: z
          .number()
          .int('A meta numérica deve ser um número inteiro.')
          .min(1, 'A meta numérica deve ser maior ou igual a 1.')
          .optional(),
        current_count: z
          .number()
          .int('O progresso atual deve ser um número inteiro.')
          .min(0, 'O progresso atual deve ser maior ou igual a zero.')
          .optional(),
        unit_label: z
          .string()
          .trim()
          .nullable()
          .optional()
          .describe('Nova unidade para contadores (ou null para limpar).'),
        completed_at: isoTimestampSchema
          .nullable()
          .optional()
          .describe('Novo timestamp ISO de conclusão (ou null para reabrir).'),
        checklist_items: checklistItemsSchema
          .optional()
          .describe('Nova lista completa de sub-etapas para metas do tipo "marco".'),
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
      goal_type,
      category,
      priority,
      target_amount_brl,
      target_count,
      current_count,
      unit_label,
      completed_at,
      checklist_items,
      target_date,
      motivation_note,
      archived,
    }) => {
      try {
        const patch: VisionGoalUpdate = {};

        if (title !== undefined) patch.title = title.trim();
        if (goal_type !== undefined) patch.goal_type = goal_type;
        if (category !== undefined) patch.category = category;
        if (priority !== undefined) patch.priority = priority;
        if (target_amount_brl !== undefined) {
          patch.target_amount_cents = brlToCents(target_amount_brl);
        }
        if (target_count !== undefined) patch.target_count = Math.max(1, Math.trunc(target_count));
        if (current_count !== undefined) patch.current_count = Math.max(0, Math.trunc(current_count));
        if (unit_label !== undefined) {
          patch.unit_label = unit_label === null ? null : unit_label.trim() || null;
        }
        if (completed_at !== undefined) {
          patch.completed_at = completed_at;
        }
        if (checklist_items !== undefined) {
          patch.checklist_items = checklist_items;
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

        // Auto-populate completed_at when a counter reaches its target or all
        // checklist items are marked done, unless completed_at was explicitly supplied.
        const shouldCheckAutoComplete =
          completed_at === undefined &&
          (goal_type !== undefined ||
            target_count !== undefined ||
            current_count !== undefined ||
            checklist_items !== undefined);

        if (shouldCheckAutoComplete) {
          const existingResult = await supabase
            .from('vision_goals')
            .select('goal_type, target_count, current_count, completed_at, checklist_items')
            .eq('id', goal_id)
            .maybeSingle();

          if (existingResult.error) {
            return errorResult(`Falha ao consultar meta: ${existingResult.error.message}`);
          }
          if (!existingResult.data) {
            return errorResult(`Meta não encontrada para o ID ${goal_id}.`);
          }

          const existing = existingResult.data;
          const nextGoalType = resolveGoalType(patch.goal_type ?? existing.goal_type);
          const nextTargetCount = Math.max(
            1,
            Math.trunc(Number(patch.target_count ?? existing.target_count ?? 1)),
          );
          const nextCurrentCount = Math.max(
            0,
            Math.trunc(Number(patch.current_count ?? existing.current_count ?? 0)),
          );
          const nextChecklist = normalizeChecklistItems(
            patch.checklist_items ?? existing.checklist_items,
          );

          if (nextGoalType === 'contador' && nextCurrentCount >= nextTargetCount) {
            patch.completed_at = existing.completed_at ?? new Date().toISOString();
          } else if (
            nextGoalType === 'marco' &&
            nextChecklist.length > 0 &&
            nextChecklist.every((item) => item.done)
          ) {
            patch.completed_at = existing.completed_at ?? new Date().toISOString();
          }
        }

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
            .select(
              'goal_type, target_amount_cents, current_amount_cents, target_count, current_count, completed_at, checklist_items',
            )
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
        let financialGoalsCount = 0;
        let nonFinancialGoalsCount = 0;

        for (const goal of activeGoals) {
          const progress = computeGoalProgress(goal);
          if (progress.isMonetary) {
            financialGoalsCount += 1;
            totalTargetCents += progress.targetCents;
            totalCurrentCents += progress.currentCents;
            totalRemainingCents += Math.max(0, progress.targetCents - progress.currentCents);
          } else {
            nonFinancialGoalsCount += 1;
          }
          if (progress.isCompleted) {
            completedGoalsCount += 1;
          }
        }

        // Mirrors calculateConsolidatedProgress2027 so over-funding one goal
        // does not mask deficits in another one, and non-financial goals never
        // contaminate monetary totals.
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
            financial_goals_count: financialGoalsCount,
            non_financial_goals_count: nonFinancialGoalsCount,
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
