/**
 * Vision — Calm, human-readable error translator (pt-BR)
 * Author: saulgabriel
 *
 * Converts technical errors (HTTP 4xx/5xx, Failed to fetch, NetworkError,
 * raw Supabase/PostgREST/RLS/JWT messages, Cloudflare AI timeouts, etc.)
 * into short, calm, non-technical Portuguese feedback.
 */

function extractRawMessage(error: unknown): string {
  if (typeof error === 'string') {
    return error.trim();
  }
  if (error instanceof Error) {
    return (error.message || '').trim();
  }
  if (error && typeof error === 'object') {
    const candidate = (error as { message?: unknown; error_description?: unknown; error?: unknown });
    if (typeof candidate.message === 'string' && candidate.message.trim()) {
      return candidate.message.trim();
    }
    if (typeof candidate.error_description === 'string' && candidate.error_description.trim()) {
      return candidate.error_description.trim();
    }
    if (typeof candidate.error === 'string' && candidate.error.trim()) {
      return candidate.error.trim();
    }
  }
  return '';
}

const TECHNICAL_LEAK_PATTERN =
  /https?:\/\/|\/api\/|\bpgrst\d*\b|\bpostgrest\b|\bpostgres(?:ql)?\b|\bsupabase\b|\brls\b|row-level security|auth\.uid\(\)|\bjwt\b|\bjson\b|\brpc\b|\bsql\b|\bschema\b|\brelation\b|\bcolumn\b|\bconstraint\b|\bviolates\b|\bduplicate key\b|\btypeerror\b|\bsyntaxerror\b|\breferenceerror\b|\bdomexception\b|\batob\b|\bbase64\b|\bcloudflare\b|\bworkers ai\b|\bvercel\b|\bhttp\s*[45]\d{2}\b|\bstatus\s*(?:code)?\s*[45]\d{2}\b|\berror\s*code\b|resposta vazia|\n\s*at\s+/i;

const SERVICE_WRAPPER_PREFIX = /^falha ao [^:]+:\s*/i;

/**
 * Converts any caught value into a short, calm `pt-BR` message suitable for UI
 * toasts and inline alerts, never exposing HTTP codes, URLs, SQL/RLS details,
 * or stack traces.
 */
export function toFriendlyError(error: unknown, fallback: string): string {
  const safeFallback = fallback.trim() || 'Não foi possível concluir a ação. Tente novamente.';
  const raw = extractRawMessage(error);

  if (!raw) {
    return safeFallback;
  }

  const lower = raw.toLowerCase();

  // 1. Network / Offline / Fetch failures
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed') ||
    lower.includes('fetch failed') ||
    lower.includes('err_network') ||
    lower.includes('err_internet_disconnected') ||
    lower.includes('offline')
  ) {
    return 'Sem conexão no momento. Verifique sua internet e tente novamente.';
  }

  // 2. Timeouts & aborted requests (including AI / serverless timeouts)
  if (
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('aborterror') ||
    lower.includes('signal is aborted') ||
    lower.includes('deadline exceeded') ||
    /\b(?:504|408)\b/.test(lower)
  ) {
    return 'O serviço demorou para responder. Tente novamente em instantes.';
  }

  // 3. Authentication credentials
  if (
    lower.includes('invalid login credentials') ||
    lower.includes('invalid_credentials') ||
    lower.includes('invalid_grant')
  ) {
    return 'E-mail ou senha incorretos.';
  }

  if (lower.includes('email not confirmed')) {
    return 'Confirme seu e-mail antes de entrar.';
  }

  // 4. Rate limiting
  if (
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    lower.includes('over_request_rate_limit') ||
    /\b429\b/.test(lower)
  ) {
    return 'Muitas tentativas em sequência. Aguarde alguns instantes.';
  }

  // 5. Expired session / JWT / 401
  if (
    lower.includes('jwt') ||
    lower.includes('refresh_token') ||
    lower.includes('invalid token') ||
    lower.includes('token is expired') ||
    lower.includes('not authenticated') ||
    lower.includes('unauthorized') ||
    lower.includes('sessão expirada') ||
    lower.includes('sessao expirada') ||
    lower.includes('sessão indisponível') ||
    lower.includes('sessao indisponivel') ||
    /\bhttp\s*401\b/.test(lower) ||
    /\bstatus\s*401\b/.test(lower)
  ) {
    return 'Sua sessão expirou. Entre novamente para continuar.';
  }

  // 6. Permissions / RLS / 403
  if (
    lower.includes('row-level security') ||
    /\brls\b/.test(lower) ||
    lower.includes('permission denied') ||
    lower.includes('insufficient_privilege') ||
    lower.includes('forbidden') ||
    /\bhttp\s*403\b/.test(lower) ||
    /\bstatus\s*403\b/.test(lower)
  ) {
    return 'Não foi possível concluir esta ação por permissão de acesso.';
  }

  // 7. File / payload size limits
  if (
    lower.includes('payload too large') ||
    lower.includes('entity too large') ||
    lower.includes('maximum allowed size') ||
    /\b413\b/.test(lower)
  ) {
    return 'O arquivo enviado excede o tamanho permitido.';
  }

  // 8. Cover AI generation availability
  if (
    lower.includes('/api/generate-cover') ||
    lower.includes('cloudflare') ||
    lower.includes('workers ai') ||
    lower.includes('gerar capa com ia')
  ) {
    return 'Não foi possível gerar a capa agora. Tente novamente em instantes.';
  }

  // 9. Server unavailability (5xx)
  if (
    lower.includes('internal server error') ||
    lower.includes('bad gateway') ||
    lower.includes('service unavailable') ||
    /\bhttp\s*5\d{2}\b/.test(lower) ||
    /\bstatus\s*5\d{2}\b/.test(lower)
  ) {
    return 'Serviço temporariamente indisponível. Tente novamente em instantes.';
  }

  // 10. Wrapped service errors (`Falha ao ...: <raw db message>`) or technical leaks
  if (
    SERVICE_WRAPPER_PREFIX.test(raw) ||
    TECHNICAL_LEAK_PATTERN.test(raw) ||
    raw.length > 140
  ) {
    return safeFallback;
  }

  return raw;
}
