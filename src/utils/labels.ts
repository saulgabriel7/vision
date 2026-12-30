/**
 * Vision — Display labels (pt-BR)
 * Author: saulgabriel
 */

import type { GoalCategory, GoalPriority, GoalType, TransactionType, VisionGoal } from '../types';
import { formatMonthYear } from './dates';

export interface CategoryOption {
  value: GoalCategory;
  label: string;
  indexLabel: string;
}

export const GOAL_TYPE_OPTIONS: readonly { value: GoalType; label: string }[] = [
  { value: 'financeiro', label: 'Financeiro' },
  { value: 'contador', label: 'Contador' },
  { value: 'marco', label: 'Marco' },
] as const;

export const GOAL_CATEGORY_OPTIONS: readonly CategoryOption[] = [
  { value: 'viagem', label: 'Viagem', indexLabel: 'VIAGENS' },
  { value: 'reserva', label: 'Reserva', indexLabel: 'RESERVA' },
  { value: 'patrimonio', label: 'Patrimônio', indexLabel: 'PATRIMÔNIO' },
  { value: 'moradia', label: 'Moradia', indexLabel: 'MORADIA' },
  { value: 'educacao', label: 'Educação', indexLabel: 'EDUCAÇÃO' },
  { value: 'mobilidade', label: 'Mobilidade', indexLabel: 'MOBILIDADE' },
  { value: 'experiencia', label: 'Experiência', indexLabel: 'EXPERIÊNCIAS' },
  { value: 'saude', label: 'Saúde & Esporte', indexLabel: 'SAÚDE & ESPORTE' },
  { value: 'espiritualidade', label: 'Espiritualidade', indexLabel: 'ESPIRITUALIDADE' },
  { value: 'negocios', label: 'Negócios', indexLabel: 'NEGÓCIOS' },
  { value: 'wishlist', label: 'Wishlist', indexLabel: 'WISHLIST' },
  { value: 'outro', label: 'Outro', indexLabel: 'OUTROS' },
] as const;

export const PRIORITY_OPTIONS: readonly { value: GoalPriority; label: string }[] = [
  { value: 'alta', label: 'Alta' },
  { value: 'media', label: 'Média' },
  { value: 'baixa', label: 'Baixa' },
] as const;

export interface TransactionTypeMeta {
  value: TransactionType;
  label: string;
  shortLabel: string;
  /** +1 adds to the month, -1 subtracts from it */
  sign: 1 | -1;
  defaultCategory: string;
}

export const TRANSACTION_TYPE_OPTIONS: readonly TransactionTypeMeta[] = [
  { value: 'entrada', label: 'Entrada', shortLabel: 'ENTRADA', sign: 1, defaultCategory: 'renda' },
  { value: 'saida_fixa', label: 'Saída fixa', shortLabel: 'FIXA', sign: -1, defaultCategory: 'custo fixo' },
  { value: 'saida_variavel', label: 'Saída variável', shortLabel: 'VARIÁVEL', sign: -1, defaultCategory: 'consumo' },
  { value: 'aporte_meta', label: 'Aporte em meta', shortLabel: 'APORTE', sign: -1, defaultCategory: 'aporte' },
] as const;

export function getCategoryOption(category: GoalCategory): CategoryOption {
  return (
    GOAL_CATEGORY_OPTIONS.find((option) => option.value === category) ??
    GOAL_CATEGORY_OPTIONS[GOAL_CATEGORY_OPTIONS.length - 1]!
  );
}

export function getTransactionTypeMeta(type: TransactionType): TransactionTypeMeta {
  return (
    TRANSACTION_TYPE_OPTIONS.find((option) => option.value === type) ??
    TRANSACTION_TYPE_OPTIONS[0]!
  );
}

/** "01 · VIAGENS · 10/2027" */
export function formatGoalIndex(
  position: number,
  goal: Pick<VisionGoal, 'category' | 'targetDate'>,
): string {
  const index = String(Math.max(0, position)).padStart(2, '0');
  return `${index} · ${getCategoryOption(goal.category).indexLabel} · ${formatMonthYear(goal.targetDate)}`;
}
