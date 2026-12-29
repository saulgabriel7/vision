/**
 * Vision — Goal Cover Generation Serverless Endpoint (Cloudflare Workers AI)
 * Author: saulgabriel
 *
 * Mounted at POST /api/generate-cover on Vercel.
 * Requires a valid Supabase user session JWT (`Authorization: Bearer <token>`).
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { z } from 'zod';
import {
  CloudflareAiError,
  enrichGoalCoverPromptWithCloudflare,
  generateCoverWithCloudflare,
  readCloudflareConfigFromEnv,
  verifySupabaseUserJwt,
} from './_lib/cloudflare.js';
import { GOAL_CATEGORIES } from './_lib/tools.js';

const generateCoverBodySchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'O título da meta é obrigatório.')
    .max(120, 'O título deve ter no máximo 120 caracteres.'),
  category: z.enum(GOAL_CATEGORIES).default('outro'),
  why: z
    .string()
    .trim()
    .max(400, 'O propósito deve ter no máximo 400 caracteres.')
    .optional()
    .nullable(),
});

export interface GenerateCoverHandlerDeps {
  verifyAuth?: typeof verifySupabaseUserJwt;
  readConfig?: typeof readCloudflareConfigFromEnv;
  enrichPrompt?: typeof enrichGoalCoverPromptWithCloudflare;
  generateImage?: typeof generateCoverWithCloudflare;
}

export function createGenerateCoverHandler(
  deps: GenerateCoverHandlerDeps = {},
) {
  const verifyAuth = deps.verifyAuth ?? verifySupabaseUserJwt;
  const readConfig = deps.readConfig ?? readCloudflareConfigFromEnv;
  const enrichPrompt = deps.enrichPrompt ?? enrichGoalCoverPromptWithCloudflare;
  const generateImage = deps.generateImage ?? generateCoverWithCloudflare;

  return async function handler(
    req: VercelRequest,
    res: VercelResponse,
  ): Promise<void> {
    res.setHeader('Cache-Control', 'no-store');

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      res.status(405).json({ error: 'Method Not Allowed. Utilize POST.' });
      return;
    }

    const auth = await verifyAuth(req.headers.authorization);
    if (!auth.ok) {
      if (auth.status === 401) {
        res.setHeader('WWW-Authenticate', 'Bearer');
      }
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const config = readConfig();
    if (!config) {
      res.status(503).json({
        error:
          'Cloudflare Workers AI não configurada. Defina CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN no servidor.',
      });
      return;
    }

    let rawBody: unknown = req.body;
    if (typeof rawBody === 'string') {
      try {
        rawBody = JSON.parse(rawBody);
      } catch {
        res.status(400).json({ error: 'JSON inválido no corpo da requisição.' });
        return;
      }
    }

    const parsed = generateCoverBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? 'Dados inválidos.';
      res.status(400).json({ error: firstIssue });
      return;
    }

    try {
      const prompt = await enrichPrompt({
        goal: {
          title: parsed.data.title,
          category: parsed.data.category,
          why: parsed.data.why ?? null,
        },
        config,
      });

      const generated = await generateImage({ prompt, config });
      res.status(200).json({
        imageBase64: generated.imageBase64,
        mimeType: generated.mimeType,
        model: generated.model,
      });
    } catch (error) {
      if (error instanceof CloudflareAiError) {
        res.status(error.status).json({ error: error.message });
        return;
      }
      console.error('[api/generate-cover] Erro inesperado:', error);
      res.status(500).json({
        error: 'Erro interno ao gerar capa com a Cloudflare Workers AI.',
      });
    }
  };
}

export default createGenerateCoverHandler();
