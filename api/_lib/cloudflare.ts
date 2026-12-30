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
  '@cf/black-forest-labs/flux-2-klein-9b';

export const DEFAULT_CLOUDFLARE_PROMPT_MODEL =
  '@cf/meta/llama-3.1-8b-instruct-fast';

export const GOAL_COVER_WIDTH = 1024;
export const GOAL_COVER_HEIGHT = 768; // Exact 4:3 matching Vision GoalCover
export const DEFAULT_FLUX_STEPS = 8;
export const DEFAULT_LUCID_STEPS = 20;
export const DEFAULT_LUCID_GUIDANCE = 5;
const PROMPT_TIMEOUT_MS = 10_000;
const REQUEST_TIMEOUT_MS = 45_000;

export type SupportedCoverMime = 'image/jpeg' | 'image/png' | 'image/webp';

export interface CloudflareConfig {
  accountId: string;
  apiToken: string;
  model: string;
  promptModel?: string;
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

const PROMPT_SYSTEM_INSTRUCTION = [
  'You are a creative director writing vivid, iconic English photography prompts for a personal Vision Board app based on a user goal (often written in Brazilian Portuguese or English).',
  'Rules:',
  '1. Identify the exact category of subject FIRST: (a) Physical product / brand / gear / wishlist item, (b) Travel destination, (c) Personal habit / sport / lifestyle, or (d) Financial / home / life milestone.',
  '2. NEVER depict Brazil, Rio de Janeiro, Christ the Redeemer, or any city/landmark unless the Title explicitly names a geographic place. The user speaking Brazilian Portuguese does NOT mean the image should show Brazil.',
  '3. For physical products, brands, models, or Category "wishlist": ALWAYS write sleek, aspirational editorial product photography (Kinfolk / Monocle / magazine studio or natural daylight lifestyle shot) of the actual physical object. Recognize everyday consumer products accurately: "On Cloud" / "On Cloud 6" / "Cloudmonster" / "Nike" / "Asics" / "Adidas" / "New Balance" = modern minimalist running sneakers with sculpted cushioned sole resting on natural travertine stone or warm concrete in crisp morning sunlight; "MacBook" / "iPhone" / "iPad" / "AirPods" = sleek modern personal tech on a clean wood desk; "Garmin" / "Apple Watch" = modern sports watch; "Kindle" = minimalist e-reader.',
  '4. For travel destinations explicitly named in Title (e.g. Coreia do Sul, Japão, Paris, Patagônia, Itália): depict iconic landmarks, recognizable architecture, scenic streets, or signature landscapes of that exact destination — NEVER a generic empty room.',
  '5. Translate Brazilian Portuguese everyday meanings accurately: "Academia" = modern fitness gym with weights, dumbbells, and training equipment (never a university or temple); "Reserva de emergência" = calm sunlit coastal horizon or peaceful modern terrace symbolizing financial peace of mind (never a first-aid kit); "Casa" = dream modern house architecture with garden; "Carro" = sleek modern car on a scenic road; "Moto" = motorcycle on a scenic highway; "Casamento" = romantic outdoor wedding celebration; "Setup" = clean modern desk workstation with monitor.',
  '6. Prioritize the literal subject in Title and Motivation. Ignore Category if it contradicts Title. Describe rich, concrete, realistic visual details: authentic real-world setting, main subject, natural golden-hour or crisp daylight, cinematic depth of field, photorealistic magazine photography.',
  '7. Start directly with the visual scene — never add a title, heading, quote, or prefix.',
  '8. Always end with: photorealistic, high detail, no text, no letters, no numbers, no logos, no watermarks.',
  '9. Output ONLY a single English paragraph (45 to 70 words), nothing else.',
].join('\n');

function sanitizePromptSegment(value: string, maxLen: number): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

/**
 * Fallback static prompt builder when LLM enrichment is unavailable.
 * Keeps the user's title/why as the clear subject without overriding it with
 * unrelated category scenery.
 */
export function buildGoalCoverPrompt(input: GoalCoverPromptInput): string {
  const title = sanitizePromptSegment(input.title, 120);
  const why = input.why ? sanitizePromptSegment(input.why, 220) : '';

  const parts = [
    `Literal editorial photograph depicting: "${title}".`,
    why ? `Additional visual context: ${why}.` : null,
    'Modern editorial photography, shot on medium format film, warm natural daylight, muted earthy palette, clean minimalist framing, shallow depth of field, high detail, 4:3 landscape composition.',
    'Strictly no text, no letters, no numbers, no logos, no watermarks, no UI overlays, no borders.',
  ];

  return parts.filter(Boolean).join(' ');
}

/**
 * Uses a fast Cloudflare Workers AI text model to translate a Brazilian
 * Portuguese goal into a concrete English visual photography prompt for FLUX.
 * Falls back cleanly to `buildGoalCoverPrompt` on any error or timeout.
 */
export async function enrichGoalCoverPromptWithCloudflare(options: {
  goal: GoalCoverPromptInput;
  config: CloudflareConfig;
  fetchImpl?: FetchLike;
}): Promise<string> {
  const { goal, config, fetchImpl = fetch } = options;
  const fallback = buildGoalCoverPrompt(goal);
  const promptModel = config.promptModel || DEFAULT_CLOUDFLARE_PROMPT_MODEL;
  const title = sanitizePromptSegment(goal.title, 120);
  const why = goal.why ? sanitizePromptSegment(goal.why, 220) : '';

  const userLines = [`Title (pt-BR): ${title}`, `Category: ${goal.category}`];
  if (why) {
    userLines.push(`Motivation (pt-BR): ${why}`);
  }

  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
    config.accountId,
  )}/ai/run/${promptModel}`;

  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        max_tokens: 140,
        temperature: 0.35,
        messages: [
          { role: 'system', content: PROMPT_SYSTEM_INSTRUCTION },
          { role: 'user', content: userLines.join(' | ') },
        ],
      }),
      signal: AbortSignal.timeout(PROMPT_TIMEOUT_MS),
    });

    if (!response.ok) {
      return fallback;
    }

    const data = (await response.json()) as {
      success?: boolean;
      result?: { response?: string };
    };
    const raw = data.result?.response?.replace(/\s+/g, ' ').trim();
    if (!raw || raw.length < 20) {
      return fallback;
    }

    const cleaned = raw
      .replace(/^["'][^"']{2,60}["']\s*[-:—]\s*/, '')
      .replace(/^["']|["']$/g, '')
      .slice(0, 600);
    if (!/no text/i.test(cleaned)) {
      return `${cleaned} Strictly no text, no letters, no numbers, no logos.`;
    }
    return cleaned;
  } catch {
    return fallback;
  }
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
  const promptModel =
    env.CLOUDFLARE_PROMPT_MODEL?.trim() || DEFAULT_CLOUDFLARE_PROMPT_MODEL;

  if (!accountId || !apiToken) {
    return null;
  }

  return { accountId, apiToken, model, promptModel };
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

export type CloudflareRequestSpec =
  | { kind: 'json'; body: Record<string, unknown> }
  | { kind: 'multipart'; fields: Record<string, string> };

/**
 * Builds the model-specific request payload matching Cloudflare Workers AI's
 * official input schemas:
 *
 * - `@cf/leonardo/lucid-origin`: JSON `{ prompt, width: 1024, height: 768, guidance: 5, steps: 20 }`
 * - `@cf/black-forest-labs/flux-2-*`: multipart/form-data `{ prompt, width, height, steps }`
 * - `@cf/black-forest-labs/flux-1-schnell`: JSON `{ prompt, steps: 8 }` (`additionalProperties: false`)
 * - Phoenix / Stable Diffusion / DreamShaper: JSON `{ prompt, width, height }`
 * - Other custom models: minimal JSON `{ prompt }`
 */
export function buildCloudflareModelRequest(
  model: string,
  prompt: string,
): CloudflareRequestSpec {
  const lower = model.toLowerCase();
  if (lower.includes('lucid-origin')) {
    return {
      kind: 'json',
      body: {
        prompt,
        width: GOAL_COVER_WIDTH,
        height: GOAL_COVER_HEIGHT,
        guidance: DEFAULT_LUCID_GUIDANCE,
        steps: DEFAULT_LUCID_STEPS,
      },
    };
  }
  if (lower.includes('flux-2-')) {
    return {
      kind: 'multipart',
      fields: {
        prompt,
        width: String(GOAL_COVER_WIDTH),
        height: String(GOAL_COVER_HEIGHT),
        steps: lower.includes('dev') ? '20' : '4',
      },
    };
  }
  if (lower.includes('flux-1-schnell')) {
    return {
      kind: 'json',
      body: {
        prompt,
        steps: DEFAULT_FLUX_STEPS,
      },
    };
  }
  if (
    lower.includes('phoenix') ||
    lower.includes('stable-diffusion') ||
    lower.includes('dreamshaper')
  ) {
    return {
      kind: 'json',
      body: {
        prompt,
        width: GOAL_COVER_WIDTH,
        height: GOAL_COVER_HEIGHT,
      },
    };
  }
  return { kind: 'json', body: { prompt } };
}

/**
 * Calls the Cloudflare Workers AI REST API to generate an editorial goal cover.
 * Supports JSON payloads (Lucid Origin, FLUX.1 Schnell, SDXL), multipart/form-data
 * (FLUX.2 Klein/Dev), and both JSON base64 or raw binary image responses.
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

  const spec = buildCloudflareModelRequest(config.model, prompt);
  const headers: Record<string, string> = {
    Authorization: `Bearer ${config.apiToken}`,
  };
  let body: string | FormData;

  if (spec.kind === 'multipart') {
    const form = new FormData();
    for (const [key, value] of Object.entries(spec.fields)) {
      form.append(key, value);
    }
    body = form;
  } else {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(spec.body);
  }

  let response: Response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers,
      body,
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
