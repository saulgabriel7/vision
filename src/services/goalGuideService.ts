/**
 * Vision — Goal Reference HTML Generation Service
 * Author: saulgabriel
 *
 * Calls `/api/generate-goal-guide` with the user's Supabase JWT to generate a
 * personalized editorial HTML reference for a goal based on its title.
 */

import type { GoalCategory, GoalType } from '../types';
import { sanitizeReferenceHtml } from '../utils/sanitizeReferenceHtml';

export interface GenerateGoalGuideParams {
  title: string;
  category: GoalCategory;
  goalType: GoalType;
  targetCount?: number;
  unitLabel?: string | null;
  targetCents?: number;
  accessToken: string;
}

export interface GeneratedGoalGuideResult {
  html: string;
  model: string;
}

export const goalGuideService = {
  async generateGuide(params: GenerateGoalGuideParams): Promise<GeneratedGoalGuideResult> {
    const response = await fetch('/api/generate-goal-guide', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.accessToken}`,
      },
      body: JSON.stringify({
        title: params.title.trim(),
        category: params.category,
        goalType: params.goalType,
        targetCount: params.targetCount,
        unitLabel: params.unitLabel?.trim() || undefined,
        targetCents: params.targetCents,
      }),
    });

    const data = (await response.json().catch(() => null)) as {
      html?: string;
      model?: string;
      error?: string;
    } | null;

    if (!response.ok || !data?.html) {
      throw new Error(
        data?.error || 'Não foi possível gerar a referência personalizada agora.',
      );
    }

    const sanitized = sanitizeReferenceHtml(data.html);
    if (!sanitized) {
      throw new Error('A referência gerada não continha conteúdo válido.');
    }

    return {
      html: sanitized,
      model: data.model ?? 'cloudflare-ai',
    };
  },
};
