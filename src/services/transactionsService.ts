/**
 * Vision — Transactions Service (Supabase Atomic RPCs)
 * Author: saulgabriel
 *
 * Uses security-invoker PostgreSQL RPCs (create_transaction_atomic /
 * delete_transaction_atomic) so RLS stays enforced and current_amount_cents
 * updates atomically whenever an `aporte_meta` is created or deleted.
 */

import { requireSupabase } from '../lib/supabase';
import type { FinancialTransaction, TransactionType } from '../types';
import { toIntegerCents } from '../utils';
import { mapTransactionRow } from './mappers';

export interface CreateTransactionPayload {
  type: TransactionType;
  amountCents: number;
  date: string;
  description: string;
  category: string;
  goalId?: string | null;
}

export const transactionsService = {
  async list(): Promise<FinancialTransaction[]> {
    const client = requireSupabase();
    const { data, error } = await client
      .from('financial_transactions')
      .select('*')
      .order('date', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Falha ao carregar lançamentos: ${error.message}`);
    }

    return (data ?? []).map(mapTransactionRow);
  },

  /**
   * Inserts a transaction and atomically increments the linked goal's
   * `current_amount_cents` when `type === 'aporte_meta'`.
   */
  async createAtomic(payload: CreateTransactionPayload): Promise<FinancialTransaction> {
    const client = requireSupabase();
    const amountCents = toIntegerCents(payload.amountCents);
    if (!Number.isInteger(amountCents) || amountCents <= 0) {
      throw new Error('O valor do lançamento deve ser inteiro e maior que zero centavos.');
    }

    const { data, error } = await client.rpc('create_transaction_atomic', {
      p_type: payload.type,
      p_amount_cents: amountCents,
      p_date: payload.date,
      p_description: payload.description.trim(),
      p_category: payload.category.trim() || 'geral',
      p_goal_id: payload.type === 'aporte_meta' ? (payload.goalId ?? null) : null,
    });

    if (error || !data) {
      throw new Error(`Falha ao registrar lançamento: ${error?.message ?? 'resposta vazia'}`);
    }

    return mapTransactionRow(data);
  },

  /**
   * Deletes a transaction and atomically decrements the linked goal's
   * `current_amount_cents` when the deleted entry was an `aporte_meta`.
   */
  async removeAtomic(id: string): Promise<void> {
    const client = requireSupabase();
    const { error } = await client.rpc('delete_transaction_atomic', {
      p_transaction_id: id,
    });

    if (error) {
      throw new Error(`Falha ao remover lançamento: ${error.message}`);
    }
  },
};
