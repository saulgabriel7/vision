/**
 * Vision — Cloudflare Workers AI Image Generation Helpers
 * Author: saulgabriel
 *
 * Calls Cloudflare Workers AI REST API (`@cf/black-forest-labs/flux-1-schnell`
 * by default) to generate 4:3 editorial goal cover images, and verifies the
 * caller's Supabase session JWT without using service_role keys.
 */

import { createClient } from '@supabase/supabase-js';
import type { GoalCategory } from '../../src/types/models.js';
import type { Database } from '../../src/types/supabase.js';
import { extractBearerToken } from './auth.js';

export const DEFAULT_CLOUDFLARE_IMAGE_MODEL =
  '@cf/black-forest-labs/flux-1-schnell';

export const GOAL_COVER_WIDTH = 1024;
export const GOAL_COVER_HEIGHT = 768; // Exact 4:3 matching Vision GoalCover
export const DEFAULT_FLUX_STEPS = 4;
const REQUEST_TIMEOUT_MS = 45_000;

export type SupportedCoverMime = 'image/jpeg' | 'image/png' | 'image/webp';

export interface CloudflareConfig {
  accountId: string;
  apiToken: string;
  model: string;
}

export interface GoalCoverPromptInput {
  title: string;
  category: GoalCategory;
  why?: string | null;
}

export interface GeneratedCoverResult {
  imageBase64: string;
  mimeType: SupportedCoverMime;
  model: string;
}

export type UserJwtAuthResult =
  | { ok: true; userId: string }
  | { ok: false; status: 401 | 500; error: string };

const CATEGORY_ART_DIRECTION: Record<GoalCategory, string> = {
  patrimonio:
    'refined architectural interior, warm oak desk, sculptural bronze object, quiet prosperity atmosphere',
  reserva:
    'serene architectural sanctuary, calm stone textures, warm morning sunlight through linen curtains, sense of stability',
  moradia:
    'minimalist modern architectural home interior, travertine, warm wood, soft natural daylight, Kinfolk magazine aesthetic',
  viagem:
    'breathtaking editorial travel landscape photography, golden hour natural light, serene horizon, poetic atmosphere',
  educacao:
    'quiet modern library study, warm sunlight across architectural shelves and open linen-bound books, calm focus',
  mobilidade:
    'scenic coastal highway or sleek minimalist mobility scene at golden hour, architectural framing, calm motion',
  experiencia:
    'memorable editorial lifestyle scene, warm natural light, tactile textures, authentic candid atmosphere',
  outro:
    'calm architectural still life, warm cream stone, botanical shadow, soft natural daylight, timeless composition',
};

function sanitizePromptSegment(value: string, maxLen: number): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

/**
 * Builds an editorial, Vision-aligned 4:3 image prompt from goal metadata.
 * Keeps output strictly text-free and faithful to the calm architectural palette.
 */
export function buildGoalCoverPrompt(input: GoalCoverPromptInput): string {
  const title = sanitizePromptSegment(input.title, 120);
  const why = input.why ? sanitizePromptSegment(input.why, 220) : '';
  const direction =
    CATEGORY_ART_DIRECTION[input.category] ?? CATEGORY_ART_DIRECTION.outro;

  const parts = [
    `Editorial photography representing the personal goal: "${title}".`,
    why ? `Context and mood: ${why}.` : null,
    `Visual direction: ${direction}.`,
    'Shot on medium format film, warm natural daylight, muted earthy palette with deep forest green and warm paper tones, refined architectural framing, shallow depth of field, high detail, 4:3 landscape composition.',
    'Strictly no text, no letters, no numbers, no logos, no watermarks, no UI overlays, no borders.',
  ];

  return parts.filter(Boolean).join(' ');
}

/**
 * Reads Cloudflare Workers AI credentials from server-only environment variables.
 */
export function readCloudflareConfigFromEnv(
  env: Record<string, string | undefined> = process.env,
): CloudflareConfig | null {
  const accountId = env.CLOUDFLARE_ACCOUNT_ID?.trim() ?? '';
  const apiToken = env.CLOUDFLARE_API_TOKEN?.trim() ?? '';
  const model =
    env.CLOUDFLARE_IMAGE_MODEL?.trim() || DEFAULT_CLOUDFLARE_IMAGE_MODEL;

  if (!accountId || !apiToken) {
    return null;
  }

  return { accountId, apiToken, model };
}

/**
 * Detects MIME type from base64 magic header bytes.
 */
export function detectMimeTypeFromBase64(
  base64: string,
  fallback: SupportedCoverMime = 'image/jpeg',
): SupportedCoverMime {
  const cleaned = base64.trim();
  if (cleaned.startsWith('iVBOR')) return 'image/png';
  if (cleaned.startsWith('UklGR')) return 'image/webp';
  if (cleaned.startsWith('/9j/')) return 'image/jpeg';
  return fallback;
}

function normalizeMimeType(raw: string | null): SupportedCoverMime {
  const lower = (raw ?? '').toLowerCase();
  if (lower.includes('image/png')) return 'image/png';
  if (lower.includes('image/webp')) return 'image/webp';
  return 'image/jpeg';
}

export class CloudflareAiError extends Error {
  readonly status: number;

  constructor(message: string, status: number = 502) {
    super(message);
    this.name = 'CloudflareAiError';
    this.status = status;
  }
}

export type FetchLike = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

/**
 * Builds the model-specific request payload matching Cloudflare Workers AI's
 * strict JSON schemas (`additionalProperties: false`).
 *
 * - `@cf/black-forest-labs/flux-1-schnell`: accepts only `{ prompt, steps }`
 *   (no `width`, `height`, or `num_steps`; client crops cleanly to 4:3 WebP).
 * - Stable Diffusion / DreamShaper models: accept `{ prompt, width, height }`.
 * - Other custom models: minimal `{ prompt }` to avoid schema rejection.
 */
export function buildCloudflareModelPayload(
  model: string,
  prompt: string,
): Record<string, unknown> {
  const lower = model.toLowerCase();
  if (lower.includes('flux-1-schnell')) {
    return {
      prompt,
      steps: DEFAULT_FLUX_STEPS,
    };
  }
  if (lower.includes('stable-diffusion') || lower.includes('dreamshaper')) {
    return {
      prompt,
      width: GOAL_COVER_WIDTH,
      height: GOAL_COVER_HEIGHT,
    };
  }
  return { prompt };
}

/**
 * Calls the Cloudflare Workers AI REST API to generate an editorial goal cover.
 * Supports both JSON `{ result: { image: "<base64>" } }` (FLUX models) and
 * raw binary image responses (Stable Diffusion models).
 */
export async function generateCoverWithCloudflare(options: {
  prompt: string;
  config: CloudflareConfig;
  fetchImpl?: FetchLike;
}): Promise<GeneratedCoverResult> {
  const { prompt, config, fetchImpl = fetch } = options;
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
    config.accountId,
  )}/ai/run/${config.model}`;

  const bodyPayload = buildCloudflareModelPayload(config.model, prompt);

  let response: Response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(bodyPayload),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new CloudflareAiError(
      `Falha ao conectar à Cloudflare Workers AI: ${detail}`,
      502,
    );
  }

  const contentType = response.headers.get('content-type') ?? '';

  if (!response.ok) {
    let reason = `HTTP ${response.status}`;
    try {
      if (contentType.includes('application/json')) {
        const errJson = (await response.json()) as {
          errors?: Array<{ message?: string }>;
        };
        const firstMsg = errJson.errors?.[0]?.message;
        if (firstMsg) reason = firstMsg;
      } else {
        const text = (await response.text()).trim();
        if (text) reason = text.slice(0, 200);
      }
    } catch {
      // Keep HTTP status fallback
    }
    throw new CloudflareAiError(
      `Cloudflare Workers AI recusou a geração (${reason}).`,
      response.status >= 400 && response.status < 500 ? 502 : 503,
    );
  }

  // Raw binary response (e.g. Stable Diffusion XL models)
  if (contentType.toLowerCase().startsWith('image/')) {
    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength === 0) {
      throw new CloudflareAiError(
        'Cloudflare Workers AI retornou uma imagem vazia.',
        502,
      );
    }
    const imageBase64 = Buffer.from(arrayBuffer).toString('base64');
    return {
      imageBase64,
      mimeType: normalizeMimeType(contentType),
      model: config.model,
    };
  }

  // Standard Workers AI JSON envelope (FLUX models)
  let payload: {
    success?: boolean;
    result?: { image?: string };
    errors?: Array<{ message?: string }>;
  };
  try {
    payload = (await response.json()) as typeof payload;
  } catch {
    throw new CloudflareAiError(
      'Resposta inválida da Cloudflare Workers AI (JSON malformado).',
      502,
    );
  }

  if (payload.success === false) {
    const firstMsg = payload.errors?.[0]?.message ?? 'erro desconhecido';
    throw new CloudflareAiError(
      `Cloudflare Workers AI retornou erro: ${firstMsg}`,
      502,
    );
  }

  const rawImage = payload.result?.image?.trim();
  if (!rawImage) {
    throw new CloudflareAiError(
      'Cloudflare Workers AI não retornou dados de imagem.',
      502,
    );
  }

  // Strip optional data URI prefix if present
  const imageBase64 = rawImage.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');

  return {
    imageBase64,
    mimeType: detectMimeTypeFromBase64(imageBase64, 'image/jpeg'),
    model: config.model,
  };
}

/**
 * Verifies the user's Supabase Auth JWT from `Authorization: Bearer <token>`.
 * Uses only the anon key (never service_role) so RLS semantics stay intact.
 */
export async function verifySupabaseUserJwt(
  authHeader: string | string[] | undefined,
  env: Record<string, string | undefined> = process.env,
): Promise<UserJwtAuthResult> {
  const token = extractBearerToken(authHeader);
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: 'Unauthorized: token de sessão ausente.',
    };
  }

  const supabaseUrl =
    env.SUPABASE_URL?.trim() || env.VITE_SUPABASE_URL?.trim() || '';
  const supabaseAnonKey =
    env.SUPABASE_ANON_KEY?.trim() || env.VITE_SUPABASE_ANON_KEY?.trim() || '';

  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      ok: false,
      status: 500,
      error: 'Configuração do Supabase ausente no servidor.',
    };
  }

  const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    return {
      ok: false,
      status: 401,
      error: 'Sessão inválida ou expirada. Faça login novamente.',
    };
  }

  return { ok: true, userId: data.user.id };
}
