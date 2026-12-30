/**
 * Vision — Display labels (pt-BR)
 * Author: saulgabriel
 */

import type { GoalCategory, GoalType, TransactionType, VisionGoal } from '../types';

export interface CategoryOption {
  value: GoalCategory;
  label: string;
  indexLabel: string;
  defaultGoalType: GoalType;
  defaultUnitLabel?: string;
}

export const GOAL_TYPE_OPTIONS: readonly {
  value: GoalType;
  label: string;
  createLabel: string;
}[] = [
  { value: 'marco', label: 'Simples', createLabel: 'Simples' },
  { value: 'financeiro', label: 'Com valor', createLabel: 'Com valor (R$)' },
  { value: 'contador', label: 'Por contagem', createLabel: 'Por contagem' },
] as const;

export const GOAL_CATEGORY_OPTIONS: readonly CategoryOption[] = [
  { value: 'viagem', label: 'Viagem', indexLabel: 'VIAGENS', defaultGoalType: 'financeiro' },
  { value: 'reserva', label: 'Reserva', indexLabel: 'RESERVA', defaultGoalType: 'financeiro' },
  { value: 'patrimonio', label: 'Patrimônio', indexLabel: 'PATRIMÔNIO', defaultGoalType: 'financeiro' },
  { value: 'moradia', label: 'Moradia', indexLabel: 'MORADIA', defaultGoalType: 'financeiro' },
  { value: 'educacao', label: 'Educação', indexLabel: 'EDUCAÇÃO', defaultGoalType: 'contador', defaultUnitLabel: 'livros' },
  { value: 'mobilidade', label: 'Mobilidade', indexLabel: 'MOBILIDADE', defaultGoalType: 'financeiro' },
  { value: 'experiencia', label: 'Experiência', indexLabel: 'EXPERIÊNCIAS', defaultGoalType: 'marco' },
  { value: 'saude', label: 'Saúde & Esporte', indexLabel: 'SAÚDE & ESPORTE', defaultGoalType: 'contador', defaultUnitLabel: 'treinos' },
  { value: 'espiritualidade', label: 'Espiritualidade', indexLabel: 'ESPIRITUALIDADE', defaultGoalType: 'marco' },
  { value: 'negocios', label: 'Negócios', indexLabel: 'NEGÓCIOS', defaultGoalType: 'financeiro' },
  { value: 'wishlist', label: 'Wishlist', indexLabel: 'WISHLIST', defaultGoalType: 'financeiro' },
  { value: 'outro', label: 'Outro', indexLabel: 'OUTROS', defaultGoalType: 'marco' },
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

/** "01 · VIAGENS" */
export function formatGoalIndex(
  position: number,
  goal: Pick<VisionGoal, 'category'>,
): string {
  const index = String(Math.max(0, position)).padStart(2, '0');
  return `${index} · ${getCategoryOption(goal.category).indexLabel}`;
}
