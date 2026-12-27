/**
 * Vision — MCP Server Authentication Helpers
 * Author: saulgabriel
 *
 * - Validates incoming MCP HTTP requests via Bearer token + timingSafeEqual.
 * - Authenticates against Supabase using anon key + user credentials
 *   (strictly respecting RLS and security-invoker RPCs; never uses service_role).
 */

import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../src/types/supabase.js';

export type McpAuthResult =
  | { ok: true }
  | { ok: false; status: 401 | 500; error: string };

export interface AuthenticatedSupabaseContext {
  supabase: SupabaseClient<Database>;
  userId: string;
}

/**
 * Extracts the token value from an `Authorization: Bearer <token>` header.
 */
export function extractBearerToken(
  authHeader: string | string[] | undefined,
): string | null {
  if (typeof authHeader !== 'string') {
    return null;
  }
  const match = /^Bearer\s+(\S+)$/i.exec(authHeader.trim());
  return match?.[1] ?? null;
}

/**
 * Compares the provided Bearer header against the expected server token
 * using `crypto.timingSafeEqual` on equal-length UTF-8 buffers.
 */
export function isValidBearerToken(
  authHeader: string | string[] | undefined,
  expectedToken: string,
): boolean {
  if (!expectedToken) {
    return false;
  }
  const providedToken = extractBearerToken(authHeader);
  if (!providedToken) {
    return false;
  }

  const expectedBuffer = Buffer.from(expectedToken, 'utf8');
  const providedBuffer = Buffer.from(providedToken, 'utf8');
  if (expectedBuffer.length !== providedBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, providedBuffer);
}

/**
 * Verifies the `Authorization: Bearer <MCP_API_TOKEN>` header of an MCP request.
 */
export function verifyMcpRequestAuth(
  req: Pick<IncomingMessage, 'headers'>,
): McpAuthResult {
  const expectedToken = process.env.MCP_API_TOKEN?.trim() ?? '';
  if (!expectedToken) {
    console.error('[api/mcp] Variável de ambiente MCP_API_TOKEN não configurada.');
    return {
      ok: false,
      status: 500,
      error: 'Configuração de autenticação do servidor MCP ausente.',
    };
  }

  if (!isValidBearerToken(req.headers.authorization, expectedToken)) {
    return {
      ok: false,
      status: 401,
      error: 'Unauthorized: header Authorization Bearer ausente ou inválido.',
    };
  }

  return { ok: true };
}

/**
 * Creates an ephemeral, non-persistent Supabase client authenticated via
 * `signInWithPassword` so RLS (`auth.uid() = user_id`) stays strictly enforced.
 */
export async function createAuthenticatedSupabaseClient(): Promise<AuthenticatedSupabaseContext> {
  const supabaseUrl = process.env.SUPABASE_URL?.trim() ?? '';
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY?.trim() ?? '';
  const email = process.env.MCP_SUPABASE_EMAIL?.trim() ?? '';
  const password = process.env.MCP_SUPABASE_PASSWORD ?? '';

  const missing: string[] = [];
  if (!supabaseUrl) missing.push('SUPABASE_URL');
  if (!supabaseAnonKey) missing.push('SUPABASE_ANON_KEY');
  if (!email) missing.push('MCP_SUPABASE_EMAIL');
  if (!password) missing.push('MCP_SUPABASE_PASSWORD');

  if (missing.length > 0) {
    throw new Error(
      `Variáveis de ambiente ausentes para o Supabase no MCP: ${missing.join(', ')}.`,
    );
  }

  const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user || !data.session) {
    throw new Error(
      `Falha ao autenticar no Supabase: ${error?.message ?? 'sessão não retornada'}.`,
    );
  }

  return {
    supabase,
    userId: data.user.id,
  };
}
