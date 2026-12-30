/**
 * Vision — Serverless AI Goal Reference HTML Generator (Vercel Function)
 * Author: saulgabriel
 *
 * POST /api/generate-goal-guide
 * Headers: Authorization: Bearer <supabase-access-token>
 * Body: {
 *   title: string,
 *   category?: GoalCategory,
 *   goalType?: GoalType,
 *   targetCount?: number,
 *   unitLabel?: string | null,
 *   targetCents?: number
 * }
 * Response 200: { html: string, model: string }
 *
 * Generates a personalized, editorial pt-BR HTML reference card tailored to
 * the goal's exact title (e.g. a 5-run 5km progression guide, a travel route
 * brief, a product buying checklist, or a reading/study roadmap).
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { GoalCategory, GoalType } from '../src/types/models.js';
import {
  DEFAULT_CLOUDFLARE_PROMPT_MODEL,
  readCloudflareConfigFromEnv,
  verifySupabaseUserJwt,
} from './_lib/cloudflare.js';

const GUIDE_TIMEOUT_MS = 20_000;

const VALID_CATEGORIES = new Set<GoalCategory>([
  'patrimonio',
  'reserva',
  'moradia',
  'viagem',
  'educacao',
  'mobilidade',
  'experiencia',
  'saude',
  'espiritualidade',
  'negocios',
  'wishlist',
  'outro',
]);

const VALID_GOAL_TYPES = new Set<GoalType>(['financeiro', 'contador', 'marco']);

const GUIDE_SYSTEM_PROMPT = [
  'Você é um editor sênior escrevendo uma ficha de referência prática e elegante em português do Brasil (pt-BR) para o aplicativo pessoal Vision.',
  'Gere APENAS um fragmento HTML semântico e limpo (sem <html>, <head>, <body>, <style>, <script>, <iframe>, <svg>, imagens ou links externos) personalizado especificamente para o título da meta informada.',
  'Diretrizes obrigatórias:',
  '1. Seja concreto e útil para o título exato. Exemplos:',
  '   - "Praticar 5 corridas de 5km" -> tabela compacta com as 5 sessões (Sessão 1 a 5, foco/ritmo sugerido, recuperação) + 3 dicas objetivas de execução.',
  '   - "Ler 12 livros" -> ritmo mensal sugerido + 3 critérios práticos para manter constância.',
  '   - "Viagem para o Japão" -> mini ficha com melhor época, regiões-chave e checklist essencial de preparação.',
  '   - "On Cloud 6" ou produto/wishlist -> ficha de referência rápida com o que avaliar (numeração, uso ideal, pontos fortes e checklist antes de comprar).',
  '   - Meta financeira/negócio -> visão objetiva com alavancas práticas e marcos de referência.',
  '2. Use SOMENTE estas tags HTML: <article>, <header>, <section>, <h3>, <h4>, <p>, <ul>, <ol>, <li>, <table>, <thead>, <tbody>, <tr>, <th>, <td>, <strong>, <em>, <small>.',
  '3. Estrutura ideal (concisa, escaneável, 120 a 260 palavras):',
  '   - <article>',
  '     - <header><p><strong>...</strong> resumo editorial em 1 frase curta.</p></header>',
  '     - 1 ou 2 <section> com <h4> (título curto) + <table> compacta OU <ul>/<ol> objetiva (máximo 5 linhas ou 5 itens).',
  '     - <p><small>Nota prática final em 1 frase.</small></p>',
  '   - </article>',
  '4. ZERO emojis. ZERO markdown (não use ```html ou **). ZERO atributos style, class, id, onclick ou href.',
  '5. Responda exclusivamente com o fragmento HTML começando em <article> e terminando em </article>.',
].join('\n');

function parseBody(req: VercelRequest): Record<string, unknown> {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try {
      const parsed: unknown = JSON.parse(req.body);
      return typeof parsed === 'object' && parsed !== null
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  return typeof req.body === 'object'
    ? (req.body as Record<string, unknown>)
    : {};
}

function cleanGeneratedHtml(raw: string): string {
  const withoutFences = raw
    .replace(/^```(?:html)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const articleMatch = withoutFences.match(/<article\b[^>]*>[\s\S]*<\/article>/i);
  const candidate = articleMatch ? articleMatch[0] : withoutFences;

  return candidate
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .trim();
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method Not Allowed. Use POST.' });
    return;
  }

  const authResult = await verifySupabaseUserJwt(req.headers.authorization);
  if (!authResult.ok) {
    res.status(authResult.status).json({ error: authResult.error });
    return;
  }

  const cfConfig = readCloudflareConfigFromEnv();
  if (!cfConfig) {
    res.status(503).json({
      error:
        'Geração de referência com IA indisponível: configure CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN no servidor.',
    });
    return;
  }

  const body = parseBody(req);
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
  if (!title) {
    res.status(400).json({ error: 'Informe o título da meta.' });
    return;
  }

  const rawCategory = typeof body.category === 'string' ? body.category : 'outro';
  const category: GoalCategory = VALID_CATEGORIES.has(rawCategory as GoalCategory)
    ? (rawCategory as GoalCategory)
    : 'outro';

  const rawGoalType = typeof body.goalType === 'string' ? body.goalType : 'marco';
  const goalType: GoalType = VALID_GOAL_TYPES.has(rawGoalType as GoalType)
    ? (rawGoalType as GoalType)
    : 'marco';

  const targetCount =
    typeof body.targetCount === 'number' && Number.isFinite(body.targetCount) && body.targetCount > 0
      ? Math.trunc(body.targetCount)
      : undefined;
  const unitLabel =
    typeof body.unitLabel === 'string' && body.unitLabel.trim()
      ? body.unitLabel.trim().slice(0, 32)
      : undefined;
  const targetCents =
    typeof body.targetCents === 'number' && Number.isFinite(body.targetCents) && body.targetCents > 0
      ? Math.trunc(body.targetCents)
      : undefined;

  const contextLines = [
    `Título da meta: ${title}`,
    `Categoria: ${category}`,
    `Formato de acompanhamento: ${goalType}`,
  ];
  if (goalType === 'contador' && targetCount) {
    contextLines.push(
      `Alvo numérico: ${targetCount}${unitLabel ? ` ${unitLabel}` : ''}`,
    );
  }
  if (goalType === 'financeiro' && targetCents) {
    const brl = (targetCents / 100).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    });
    contextLines.push(`Valor de referência: ${brl}`);
  }

  const model = cfConfig.promptModel || DEFAULT_CLOUDFLARE_PROMPT_MODEL;
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
    cfConfig.accountId,
  )}/ai/run/${model}`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfConfig.apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        max_tokens: 720,
        temperature: 0.4,
        messages: [
          { role: 'system', content: GUIDE_SYSTEM_PROMPT },
          { role: 'user', content: contextLines.join('\n') },
        ],
      }),
      signal: AbortSignal.timeout(GUIDE_TIMEOUT_MS),
    });

    if (!response.ok) {
      res.status(502).json({
        error: 'Não foi possível gerar a referência da meta agora.',
      });
      return;
    }

    const data = (await response.json()) as {
      success?: boolean;
      result?: { response?: string };
    };
    const raw = data.result?.response?.trim() ?? '';
    const html = cleanGeneratedHtml(raw);

    if (!html || html.length < 24) {
      res.status(502).json({
        error: 'A IA retornou uma referência vazia. Tente novamente.',
      });
      return;
    }

    res.status(200).json({ html, model });
  } catch (err) {
    console.error('[api/generate-goal-guide] Erro inesperado:', err);
    res.status(502).json({
      error: 'Erro ao gerar a referência personalizada da meta.',
    });
  }
}
