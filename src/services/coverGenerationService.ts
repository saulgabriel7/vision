/**
 * Vision — Goal Cover AI Generation Service (Cloudflare Workers AI via /api/generate-cover)
 * Author: saulgabriel
 *
 * Calls the authenticated Vercel serverless endpoint, decodes the returned
 * base64 image, and compresses it client-side to a 4:3 WebP ready for
 * Supabase Storage (`goal-covers/{userId}/{goalId}.webp`).
 */

import { compressImageToWebP, type CompressedImageResult } from '../db';
import type { GoalCategory } from '../types';

export interface GenerateCoverRequest {
  title: string;
  category: GoalCategory;
  why?: string;
  accessToken: string;
  signal?: AbortSignal;
}

export interface GeneratedCoverBlob extends CompressedImageResult {
  originalName: string;
  model: string;
}

interface GenerateCoverApiResponse {
  imageBase64?: string;
  mimeType?: string;
  model?: string;
  error?: string;
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const cleaned = base64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').trim();
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'image/jpeg' });
}

export const coverGenerationService = {
  async generateCoverBlob(input: GenerateCoverRequest): Promise<GeneratedCoverBlob> {
    if (!input.accessToken) {
      throw new Error('Sessão indisponível para gerar capa com IA.');
    }

    const response = await fetch('/api/generate-cover', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${input.accessToken}`,
      },
      body: JSON.stringify({
        title: input.title,
        category: input.category,
        why: input.why?.trim() || undefined,
      }),
      signal: input.signal,
    });

    const contentType = response.headers.get('content-type') ?? '';
    let payload: GenerateCoverApiResponse = {};
    if (contentType.includes('application/json')) {
      payload = (await response.json().catch(() => ({}))) as GenerateCoverApiResponse;
    }

    if (!response.ok) {
      const message =
        payload.error ||
        (response.status === 404
          ? 'Endpoint /api/generate-cover indisponível neste ambiente (use vercel dev ou deploy na Vercel).'
          : `Falha ao gerar capa com IA (HTTP ${response.status}).`);
      throw new Error(message);
    }

    if (!payload.imageBase64) {
      throw new Error('A Cloudflare Workers AI não retornou uma imagem.');
    }

    const rawBlob = base64ToBlob(
      payload.imageBase64,
      payload.mimeType || 'image/jpeg',
    );
    const compressed = await compressImageToWebP(rawBlob);

    return {
      ...compressed,
      originalName: 'cloudflare-ai-cover.webp',
      model: payload.model ?? 'cloudflare-workers-ai',
    };
  },
};
