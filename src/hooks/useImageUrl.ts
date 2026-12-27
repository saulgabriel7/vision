/**
 * Vision — Signed URL hook for private Supabase Storage covers
 * Author: saulgabriel
 *
 * Uses storageService.getSignedCoverUrl() backed by an in-memory TTL cache.
 */

import { useEffect, useState } from 'react';
import { invalidateSignedCoverUrl, storageService } from '../services';

export function releaseImageUrl(path: string): void {
  invalidateSignedCoverUrl(path);
}

export function useImageUrl(coverPath: string | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!coverPath) {
      setUrl(null);
      return;
    }

    let cancelled = false;
    storageService
      .getSignedCoverUrl(coverPath)
      .then((next) => {
        if (!cancelled) setUrl(next);
      })
      .catch(() => {
        if (!cancelled) setUrl(null);
      });

    return () => {
      cancelled = true;
    };
  }, [coverPath]);

  return url;
}
