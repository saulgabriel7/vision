/**
 * Vision — Supabase Client Singleton
 * Author: saulgabriel
 *
 * Reads VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY from environment variables.
 * Never embeds private service-role keys in the browser bundle.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/supabase';

const rawUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const rawAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseUrl = rawUrl?.trim() || '';
export const supabaseAnonKey = rawAnonKey?.trim() || '';

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('seu-projeto.supabase.co') &&
    !supabaseAnonKey.includes('sua-chave-anon-publica'),
);

export const supabase: SupabaseClient<Database> | null = isSupabaseConfigured
  ? createClient<Database>(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: 'horizonte27:auth',
      },
      realtime: {
        params: {
          eventsPerSecond: 5,
        },
      },
    })
  : null;

/**
 * Returns the active Supabase client or throws a clear configuration error.
 */
export function requireSupabase(): SupabaseClient<Database> {
  if (!supabase) {
    throw new Error(
      'Supabase não configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY em .env.local.',
    );
  }
  return supabase;
}

export const GOAL_COVERS_BUCKET = 'goal-covers' as const;
