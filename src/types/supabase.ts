/**
 * Vision — Supabase Database Row Types
 * Author: saulgabriel
 */

import type {
  GoalCategory,
  GoalChecklistItem,
  GoalType,
  MilestonePercent,
  TransactionType,
} from './models';

export type VisionGoalRow = {
  id: string;
  user_id: string;
  title: string;
  goal_type: GoalType;
  category: GoalCategory;
  target_amount_cents: number;
  current_amount_cents: number;
  target_count: number;
  current_count: number;
  unit_label: string | null;
  completed_at: string | null;
  checklist_items: GoalChecklistItem[];
  target_date: string;
  cover_image_path: string | null;
  motivation_note: string | null;
  reference_html: string | null;
  milestones: MilestonePercent[];
  archived: boolean;
  created_at: string;
  updated_at: string;
};

export type VisionGoalInsert = {
  id?: string;
  user_id?: string;
  title: string;
  goal_type?: GoalType;
  category?: GoalCategory;
  target_amount_cents?: number;
  current_amount_cents?: number;
  target_count?: number;
  current_count?: number;
  unit_label?: string | null;
  completed_at?: string | null;
  checklist_items?: GoalChecklistItem[];
  target_date: string;
  cover_image_path?: string | null;
  motivation_note?: string | null;
  reference_html?: string | null;
  milestones?: MilestonePercent[];
  archived?: boolean;
  created_at?: string;
  updated_at?: string;
};

export type VisionGoalUpdate = {
  id?: string;
  user_id?: string;
  title?: string;
  goal_type?: GoalType;
  category?: GoalCategory;
  target_amount_cents?: number;
  current_amount_cents?: number;
  target_count?: number;
  current_count?: number;
  unit_label?: string | null;
  completed_at?: string | null;
  checklist_items?: GoalChecklistItem[];
  target_date?: string;
  cover_image_path?: string | null;
  motivation_note?: string | null;
  reference_html?: string | null;
  milestones?: MilestonePercent[];
  archived?: boolean;
  created_at?: string;
  updated_at?: string;
};

export type FinancialTransactionRow = {
  id: string;
  user_id: string;
  type: TransactionType;
  amount_cents: number;
  date: string;
  description: string;
  category: string;
  goal_id: string | null;
  created_at: string;
};

export type FinancialTransactionInsert = {
  id?: string;
  user_id?: string;
  type: TransactionType;
  amount_cents: number;
  date: string;
  description: string;
  category?: string;
  goal_id?: string | null;
  created_at?: string;
};

export type FinancialTransactionUpdate = {
  id?: string;
  user_id?: string;
  type?: TransactionType;
  amount_cents?: number;
  date?: string;
  description?: string;
  category?: string;
  goal_id?: string | null;
  created_at?: string;
};

export type Database = {
  public: {
    Tables: {
      vision_goals: {
        Row: VisionGoalRow;
        Insert: VisionGoalInsert;
        Update: VisionGoalUpdate;
        Relationships: [];
      };
      financial_transactions: {
        Row: FinancialTransactionRow;
        Insert: FinancialTransactionInsert;
        Update: FinancialTransactionUpdate;
        Relationships: [
          {
            foreignKeyName: 'financial_transactions_goal_id_fkey';
            columns: ['goal_id'];
            isOneToOne: false;
            referencedRelation: 'vision_goals';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      create_transaction_atomic: {
        Args: {
          p_type: TransactionType;
          p_amount_cents: number;
          p_date: string;
          p_description: string;
          p_category: string;
          p_goal_id?: string | null;
        };
        Returns: FinancialTransactionRow;
      };
      delete_transaction_atomic: {
        Args: {
          p_transaction_id: string;
        };
        Returns: boolean;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
