import { describe, expect, it } from 'bun:test';
import http from 'node:http';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  CloudflareAiError,
  DEFAULT_CLOUDFLARE_IMAGE_MODEL,
  DEFAULT_CLOUDFLARE_PROMPT_MODEL,
  GOAL_COVER_HEIGHT,
  GOAL_COVER_WIDTH,
  buildCloudflareModelRequest,
  buildGoalCoverPrompt,
  detectMimeTypeFromBase64,
  enrichGoalCoverPromptWithCloudflare,
  generateCoverWithCloudflare,
  readCloudflareConfigFromEnv,
  verifySupabaseUserJwt,
} from './cloudflare.js';
import { createGenerateCoverHandler } from '../generate-cover.js';

function decorateVercelResponse(res: http.ServerResponse): VercelResponse {
  const vRes = res as VercelResponse;
  vRes.status = (code: number) => {
    res.statusCode = code;
    return vRes;
  };
  vRes.json = (body: unknown) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(body));
    return vRes;
  };
  vRes.send = (body: unknown) => {
    res.end(typeof body === 'string' ? body : JSON.stringify(body));
    return vRes;
  };
  vRes.redirect = () => vRes;
  return vRes;
}

describe('Cloudflare Workers AI helpers', () => {
  it('builds a clean editorial 4:3 prompt without text/watermarks', () => {
    const prompt = buildGoalCoverPrompt({
      title: '  Viagem   de inverno na Patagônia  ',
      category: 'viagem',
      why: 'Conhecer Ushuaia e El Calafate em família',
    });

    expect(prompt).toContain('Viagem de inverno na Patagônia');
    expect(prompt).toContain('Conhecer Ushuaia e El Calafate em família');
    expect(prompt).toContain('4:3 landscape');
    expect(prompt).toContain('Strictly no text');
    expect(prompt).not.toContain('  ');
  });

  it('reads Cloudflare env config with default FLUX.2 Klein 9B model', () => {
    expect(readCloudflareConfigFromEnv({})).toBeNull();
    expect(
      readCloudflareConfigFromEnv({ CLOUDFLARE_ACCOUNT_ID: 'acc-1' }),
    ).toBeNull();
    expect(
      readCloudflareConfigFromEnv({
        CLOUDFLARE_ACCOUNT_ID: ' acc-123 ',
        CLOUDFLARE_API_TOKEN: ' tok-456 ',
      }),
    ).toEqual({
      accountId: 'acc-123',
      apiToken: 'tok-456',
      model: DEFAULT_CLOUDFLARE_IMAGE_MODEL,
      promptModel: DEFAULT_CLOUDFLARE_PROMPT_MODEL,
    });
    expect(
      readCloudflareConfigFromEnv({
        CLOUDFLARE_ACCOUNT_ID: 'acc-123',
        CLOUDFLARE_API_TOKEN: 'tok-456',
        CLOUDFLARE_IMAGE_MODEL: '@cf/black-forest-labs/flux-2-klein-4b',
      })?.model,
    ).toBe('@cf/black-forest-labs/flux-2-klein-4b');
  });

  it('detects MIME type from base64 magic headers', () => {
    expect(detectMimeTypeFromBase64('/9j/4AAQSkZJRg==')).toBe('image/jpeg');
    expect(detectMimeTypeFromBase64('iVBORw0KGgo=')).toBe('image/png');
    expect(detectMimeTypeFromBase64('UklGRiQAAABXRUJQ')).toBe('image/webp');
    expect(detectMimeTypeFromBase64('unknown', 'image/jpeg')).toBe('image/jpeg');
  });

  it('calls Cloudflare Workers AI REST endpoint (multipart for FLUX.2) and parses JSON base64 response', async () => {
    let capturedUrl = '';
    let capturedAuth = '';
    let capturedFields: Record<string, string> = {};

    const mockFetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      const headers = init?.headers as Record<string, string>;
      capturedAuth = headers.Authorization ?? '';
      if (init?.body instanceof FormData) {
        const entries: Record<string, string> = {};
        init.body.forEach((value, key) => {
          entries[key] = String(value);
        });
        capturedFields = entries;
      }

      return new Response(
        JSON.stringify({
          success: true,
          result: { image: '/9j/4AAQSkZJRgABAQAAAQABAAD/' },
          errors: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const result = await generateCoverWithCloudflare({
      prompt: 'Editorial landscape',
      config: {
        accountId: 'acc-999',
        apiToken: 'cf-secret',
        model: DEFAULT_CLOUDFLARE_IMAGE_MODEL,
      },
      fetchImpl: mockFetch,
    });

    expect(capturedUrl).toBe(
      `https://api.cloudflare.com/client/v4/accounts/acc-999/ai/run/${DEFAULT_CLOUDFLARE_IMAGE_MODEL}`,
    );
    expect(capturedAuth).toBe('Bearer cf-secret');
    expect(capturedFields).toEqual({
      prompt: 'Editorial landscape',
      width: String(GOAL_COVER_WIDTH),
      height: String(GOAL_COVER_HEIGHT),
      steps: '4',
    });
    expect(
      buildCloudflareModelRequest(
        '@cf/leonardo/lucid-origin',
        'Seoul skyline',
      ),
    ).toEqual({
      kind: 'json',
      body: {
        prompt: 'Seoul skyline',
        width: GOAL_COVER_WIDTH,
        height: GOAL_COVER_HEIGHT,
        guidance: 5,
        steps: 20,
      },
    });
    expect(
      buildCloudflareModelRequest(
        '@cf/black-forest-labs/flux-1-schnell',
        'Seoul skyline',
      ),
    ).toEqual({
      kind: 'json',
      body: { prompt: 'Seoul skyline', steps: 8 },
    });
    expect(
      buildCloudflareModelRequest(
        '@cf/black-forest-labs/flux-2-klein-9b',
        'Seoul skyline',
      ),
    ).toEqual({
      kind: 'multipart',
      fields: {
        prompt: 'Seoul skyline',
        width: String(GOAL_COVER_WIDTH),
        height: String(GOAL_COVER_HEIGHT),
        steps: '4',
      },
    });
    expect(
      buildCloudflareModelRequest(
        '@cf/stabilityai/stable-diffusion-xl-base-1.0',
        'Minimal home',
      ),
    ).toEqual({
      kind: 'json',
      body: {
        prompt: 'Minimal home',
        width: GOAL_COVER_WIDTH,
        height: GOAL_COVER_HEIGHT,
      },
    });
    expect(
      buildCloudflareModelRequest('@cf/custom/unknown-model', 'Custom'),
    ).toEqual({ kind: 'json', body: { prompt: 'Custom' } });
    expect(result).toEqual({
      imageBase64: '/9j/4AAQSkZJRgABAQAAAQABAAD/',
      mimeType: 'image/jpeg',
      model: DEFAULT_CLOUDFLARE_IMAGE_MODEL,
    });
  });

  it('supports raw binary image responses (e.g. SDXL fallback models)', async () => {
    const fakePngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);
    const mockFetch = async () =>
      new Response(fakePngBytes, {
        status: 200,
        headers: { 'Content-Type': 'image/png' },
      });

    const result = await generateCoverWithCloudflare({
      prompt: 'Minimal home',
      config: {
        accountId: 'acc-1',
        apiToken: 'tok-1',
        model: '@cf/stabilityai/stable-diffusion-xl-base-1.0',
      },
      fetchImpl: mockFetch,
    });

    expect(result.mimeType).toBe('image/png');
    expect(result.imageBase64).toBe(Buffer.from(fakePngBytes).toString('base64'));
  });

  it('throws CloudflareAiError on HTTP failure or empty image payload', async () => {
    const failingFetch = async () =>
      new Response(
        JSON.stringify({
          success: false,
          errors: [{ message: 'Invalid API token' }],
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      );

    await expect(
      generateCoverWithCloudflare({
        prompt: 'Test',
        config: {
          accountId: 'acc-1',
          apiToken: 'bad',
          model: DEFAULT_CLOUDFLARE_IMAGE_MODEL,
        },
        fetchImpl: failingFetch,
      }),
    ).rejects.toBeInstanceOf(CloudflareAiError);

    const emptyFetch = async () =>
      new Response(JSON.stringify({ success: true, result: {} }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });

    await expect(
      generateCoverWithCloudflare({
        prompt: 'Test',
        config: {
          accountId: 'acc-1',
          apiToken: 'tok',
          model: DEFAULT_CLOUDFLARE_IMAGE_MODEL,
        },
        fetchImpl: emptyFetch,
      }),
    ).rejects.toBeInstanceOf(CloudflareAiError);
  });

  it('enriches pt-BR goal into concrete English prompt via Cloudflare LLM with fallback', async () => {
    const okFetch = async () =>
      new Response(
        JSON.stringify({
          success: true,
          result: {
            response:
              'Editorial photograph of a sleek minimalist fitness gym with matte black dumbbells and warm morning sunlight, no text, no letters, no numbers, no logos.',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );

    const enriched = await enrichGoalCoverPromptWithCloudflare({
      goal: { title: 'Academia', category: 'viagem' },
      config: {
        accountId: 'acc-1',
        apiToken: 'tok-1',
        model: DEFAULT_CLOUDFLARE_IMAGE_MODEL,
      },
      fetchImpl: okFetch,
    });
    expect(enriched).toContain('minimalist fitness gym');

    const failedFetch = async () =>
      new Response('error', { status: 500 });

    const fallback = await enrichGoalCoverPromptWithCloudflare({
      goal: { title: 'Academia', category: 'viagem' },
      config: {
        accountId: 'acc-1',
        apiToken: 'tok-1',
        model: DEFAULT_CLOUDFLARE_IMAGE_MODEL,
      },
      fetchImpl: failedFetch,
    });
    expect(fallback).toContain('Academia');
    expect(fallback).toContain('Strictly no text');
  });

  it('rejects missing Bearer header in verifySupabaseUserJwt', async () => {
    const res = await verifySupabaseUserJwt(undefined, {});
    expect(res).toMatchObject({ ok: false, status: 401 });
  });
});

describe('HTTP endpoint /api/generate-cover', () => {
  it('enforces 405, 401, 503, 400 and returns generated cover on valid POST', async () => {
    let cfConfigured = true;
    const customHandler = createGenerateCoverHandler({
      verifyAuth: async (header) =>
        header === 'Bearer valid-jwt'
          ? { ok: true, userId: 'user-1' }
          : { ok: false, status: 401, error: 'Unauthorized' },
      readConfig: () =>
        cfConfigured
          ? {
              accountId: 'acc-1',
              apiToken: 'tok-1',
              model: DEFAULT_CLOUDFLARE_IMAGE_MODEL,
            }
          : null,
      enrichPrompt: async ({ goal }) => `Enriched English prompt for ${goal.title}`,
      generateImage: async () => ({
        imageBase64: '/9j/mocked-image',
        mimeType: 'image/jpeg',
        model: DEFAULT_CLOUDFLARE_IMAGE_MODEL,
      }),
    });

    const server = http.createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      const vReq = req as VercelRequest;
      vReq.query = {};
      vReq.cookies = {};
      vReq.body = raw ? raw : undefined;
      await customHandler(vReq, decorateVercelResponse(res));
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Failed to start test HTTP server');
    }
    const url = `http://127.0.0.1:${address.port}/api/generate-cover`;

    try {
      const getRes = await fetch(url);
      expect(getRes.status).toBe(405);
      expect(getRes.headers.get('allow')).toBe('POST');

      const unauthRes = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Viagem', category: 'viagem' }),
      });
      expect(unauthRes.status).toBe(401);

      cfConfigured = false;
      const noCfgRes = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer valid-jwt',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ title: 'Viagem', category: 'viagem' }),
      });
      expect(noCfgRes.status).toBe(503);

      cfConfigured = true;
      const badBodyRes = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer valid-jwt',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ title: '   ', category: 'viagem' }),
      });
      expect(badBodyRes.status).toBe(400);

      const okRes = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer valid-jwt',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title: 'Viagem na Patagônia',
          category: 'viagem',
          why: 'Férias de inverno em 2027',
        }),
      });
      expect(okRes.status).toBe(200);
      const data = (await okRes.json()) as {
        imageBase64: string;
        mimeType: string;
        model: string;
      };
      expect(data).toEqual({
        imageBase64: '/9j/mocked-image',
        mimeType: 'image/jpeg',
        model: DEFAULT_CLOUDFLARE_IMAGE_MODEL,
      });
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
    }
  });
});
