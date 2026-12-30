/**
 * Vision — Goals Service (Supabase)
 * Author: saulgabriel
 */

import { requireSupabase } from '../lib/supabase';
import type {
  GoalCategory,
  GoalChecklistItem,
  GoalType,
  VisionGoal,
  VisionGoalUpdate,
  YearMonth,
} from '../types';
import { MILESTONE_PERCENTS, toIntegerCents } from '../utils';
import { mapGoalRow } from './mappers';

export interface CreateGoalPayload {
  id?: string;
  userId: string;
  title: string;
  goalType?: GoalType;
  category: GoalCategory;
  targetCents: number;
  currentCents?: number;
  targetCount?: number;
  currentCount?: number;
  unitLabel?: string | null;
  completedAt?: string | null;
  checklistItems?: GoalChecklistItem[];
  targetDate: YearMonth;
  coverImagePath?: string | null;
  motivationNote?: string | null;
  referenceHtml?: string | null;
}

export interface UpdateGoalPayload {
  title?: string;
  goalType?: GoalType;
  category?: GoalCategory;
  targetCents?: number;
  currentCents?: number;
  targetCount?: number;
  currentCount?: number;
  unitLabel?: string | null;
  completedAt?: string | null;
  checklistItems?: GoalChecklistItem[];
  targetDate?: YearMonth;
  coverImagePath?: string | null;
  motivationNote?: string | null;
  referenceHtml?: string | null;
  archived?: boolean;
}

export const goalsService = {
  async list(): Promise<VisionGoal[]> {
    const client = requireSupabase();
    const { data, error } = await client
      .from('vision_goals')
      .select('*')
      .order('created_at', { ascending: true });

    if (error) {
      throw new Error(`Falha ao carregar metas: ${error.message}`);
    }

    return (data ?? []).map((row, index) => mapGoalRow(row, index));
  },

  async create(payload: CreateGoalPayload): Promise<VisionGoal> {
    const client = requireSupabase();
    const goalType: GoalType = payload.goalType ?? 'financeiro';
    const targetCents =
      goalType === 'financeiro' ? Math.max(0, toIntegerCents(payload.targetCents)) : 0;
    const currentCents =
      goalType === 'financeiro' ? Math.max(0, toIntegerCents(payload.currentCents ?? 0)) : 0;
    const targetCount = Math.max(1, Math.trunc(payload.targetCount ?? 1));
    const currentCount = Math.max(0, Math.trunc(payload.currentCount ?? 0));

    const { data, error } = await client
      .from('vision_goals')
      .insert({
        id: payload.id,
        user_id: payload.userId,
        title: payload.title.trim(),
        goal_type: goalType,
        category: payload.category,
        target_amount_cents: targetCents,
        current_amount_cents: currentCents,
        target_count: targetCount,
        current_count: currentCount,
        unit_label: payload.unitLabel?.trim() || null,
        completed_at: payload.completedAt ?? null,
        checklist_items: payload.checklistItems ?? [],
        target_date: payload.targetDate,
        cover_image_path: payload.coverImagePath ?? null,
        motivation_note: payload.motivationNote?.trim() || null,
        reference_html: payload.referenceHtml?.trim() || null,
        milestones: [...MILESTONE_PERCENTS],
        archived: false,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Falha ao criar meta: ${error?.message ?? 'resposta vazia'}`);
    }

    return mapGoalRow(data, 0);
  },

  async update(id: string, payload: UpdateGoalPayload): Promise<VisionGoal> {
    const client = requireSupabase();
    const patch: VisionGoalUpdate = {};

    if (payload.title !== undefined) patch.title = payload.title.trim();
    if (payload.goalType !== undefined) patch.goal_type = payload.goalType;
    if (payload.category !== undefined) patch.category = payload.category;
    if (payload.targetCents !== undefined) {
      patch.target_amount_cents = Math.max(0, toIntegerCents(payload.targetCents));
    }
    if (payload.currentCents !== undefined) {
      patch.current_amount_cents = Math.max(0, toIntegerCents(payload.currentCents));
    }
    if (payload.targetCount !== undefined) {
      patch.target_count = Math.max(1, Math.trunc(payload.targetCount));
    }
    if (payload.currentCount !== undefined) {
      patch.current_count = Math.max(0, Math.trunc(payload.currentCount));
    }
    if (payload.unitLabel !== undefined) {
      patch.unit_label = payload.unitLabel?.trim() || null;
    }
    if (payload.completedAt !== undefined) {
      patch.completed_at = payload.completedAt;
    }
    if (payload.checklistItems !== undefined) {
      patch.checklist_items = payload.checklistItems;
    }
    if (payload.targetDate !== undefined) patch.target_date = payload.targetDate;
    if (payload.coverImagePath !== undefined) patch.cover_image_path = payload.coverImagePath;
    if (payload.motivationNote !== undefined) {
      patch.motivation_note = payload.motivationNote?.trim() || null;
    }
    if (payload.referenceHtml !== undefined) {
      patch.reference_html = payload.referenceHtml?.trim() || null;
    }
    if (payload.archived !== undefined) patch.archived = payload.archived;

    const { data, error } = await client
      .from('vision_goals')
      .update(patch)
      .eq('id', id)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Falha ao atualizar meta: ${error?.message ?? 'resposta vazia'}`);
    }

    return mapGoalRow(data, 0);
  },

  async remove(id: string): Promise<void> {
    const client = requireSupabase();
    const { error } = await client.from('vision_goals').delete().eq('id', id);

    if (error) {
      throw new Error(`Falha ao excluir meta: ${error.message}`);
    }
  },
};
