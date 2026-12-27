/**
 * Vision — Private Storage Service (Supabase goal-covers bucket)
 * Author: saulgabriel
 *
 * Compresses cover images to 4:3 WebP on the client before uploading to
 * `goal-covers/{userId}/{goalId}.webp`. Displays images via `createSignedUrl`
 * backed by an in-memory TTL cache.
 */

import { GOAL_COVERS_BUCKET, requireSupabase } from '../lib/supabase';
import { compressImageToWebP } from '../db/imageCompression';

const SIGNED_URL_TTL_SECONDS = 60 * 55; // 55 min
const CACHE_SAFETY_BUFFER_MS = 5 * 60 * 1000; // Refresh 5 min before expiry

interface CachedSignedUrl {
  url: string;
  expiresAt: number;
}

const signedUrlCache = new Map<string, CachedSignedUrl>();
const pendingRequests = new Map<string, Promise<string | null>>();

export function buildGoalCoverPath(userId: string, goalId: string): string {
  return `${userId}/${goalId}.webp`;
}

export function invalidateSignedCoverUrl(path: string): void {
  signedUrlCache.delete(path);
}

export function clearSignedCoverUrlCache(): void {
  signedUrlCache.clear();
  pendingRequests.clear();
}

export const storageService = {
  /**
   * Compresses an image file/blob to lightweight 4:3 WebP and uploads it
   * to the private `goal-covers/{userId}/{goalId}.webp` path.
   */
  async uploadGoalCover(
    userId: string,
    goalId: string,
    input: Blob,
  ): Promise<{ path: string; sizeBytes: number; width: number; height: number; mimeType: string }> {
    const client = requireSupabase();
    const compressed = await compressImageToWebP(input);
    const path = buildGoalCoverPath(userId, goalId);

    const { error } = await client.storage
      .from(GOAL_COVERS_BUCKET)
      .upload(path, compressed.blob, {
        contentType: compressed.mimeType,
        upsert: true,
        cacheControl: '3600',
      });

    if (error) {
      throw new Error(`Falha ao enviar capa: ${error.message}`);
    }

    // Invalidate old cached URL and eagerly fetch a fresh one
    signedUrlCache.delete(path);
    void storageService.getSignedCoverUrl(path, { forceRefresh: true });

    return {
      path,
      sizeBytes: compressed.sizeBytes,
      width: compressed.width,
      height: compressed.height,
      mimeType: compressed.mimeType,
    };
  },

  /**
   * Uploads an already-compressed WebP blob directly to `goal-covers/{userId}/{goalId}.webp`.
   */
  async uploadCompressedCoverBlob(
    userId: string,
    goalId: string,
    blob: Blob,
    mimeType: string = 'image/webp',
  ): Promise<string> {
    const client = requireSupabase();
    const path = buildGoalCoverPath(userId, goalId);

    const { error } = await client.storage
      .from(GOAL_COVERS_BUCKET)
      .upload(path, blob, {
        contentType: mimeType,
        upsert: true,
        cacheControl: '3600',
      });

    if (error) {
      throw new Error(`Falha ao enviar capa: ${error.message}`);
    }

    signedUrlCache.delete(path);
    void storageService.getSignedCoverUrl(path, { forceRefresh: true });
    return path;
  },

  async removeGoalCover(path: string): Promise<void> {
    const client = requireSupabase();
    signedUrlCache.delete(path);
    const { error } = await client.storage.from(GOAL_COVERS_BUCKET).remove([path]);
    if (error) {
      throw new Error(`Falha ao remover capa: ${error.message}`);
    }
  },

  /**
   * Retrieves a signed URL for a private cover image, cached in memory
   * until 5 minutes before expiration.
   */
  async getSignedCoverUrl(
    path: string,
    options?: { forceRefresh?: boolean },
  ): Promise<string | null> {
    const now = Date.now();
    if (!options?.forceRefresh) {
      const cached = signedUrlCache.get(path);
      if (cached && cached.expiresAt > now) {
        return cached.url;
      }
    }

    const inFlight = pendingRequests.get(path);
    if (inFlight && !options?.forceRefresh) {
      return inFlight;
    }

    const request = (async () => {
      try {
        const client = requireSupabase();
        const { data, error } = await client.storage
          .from(GOAL_COVERS_BUCKET)
          .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);

        if (error || !data?.signedUrl) {
          return null;
        }

        // Cache-bust query isn't appended because signed URLs include a fresh token
        signedUrlCache.set(path, {
          url: data.signedUrl,
          expiresAt: Date.now() + SIGNED_URL_TTL_SECONDS * 1000 - CACHE_SAFETY_BUFFER_MS,
        });
        return data.signedUrl;
      } catch {
        return null;
      } finally {
        pendingRequests.delete(path);
      }
    })();

    pendingRequests.set(path, request);
    return request;
  },
};
