/**
 * Vision — Client-Side Image Compression (WebP, 4:3)
 * Author: saulgabriel
 *
 * Automatically center-crops uploaded images to an exact 4:3 aspect ratio
 * and encodes them to lightweight WebP on the client before storing in IndexedDB.
 */

import type { StoredImageMimeType } from '../types';

export interface ImageCompressionOptions {
  /** Target maximum width in pixels (height is derived as 3/4 of width). Default: 1200. */
  maxWidth?: number;
  /** Target maximum output byte size. Default: 220 KB. */
  maxBytes?: number;
  /** Initial WebP encoding quality (0..1). Default: 0.84. */
  initialQuality?: number;
  /** Minimum acceptable WebP encoding quality (0..1). Default: 0.48. */
  minQuality?: number;
}

export interface CompressedImageResult {
  blob: Blob;
  mimeType: StoredImageMimeType;
  width: number;
  height: number;
  sizeBytes: number;
}

export const MAX_RAW_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB

export const ALLOWED_UPLOAD_MIME_TYPES: readonly string[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
] as const;

const TARGET_ASPECT_RATIO = 4 / 3;
const DEFAULT_MAX_WIDTH = 1200;
const DEFAULT_MAX_BYTES = 220 * 1024;
const DEFAULT_INITIAL_QUALITY = 0.84;
const DEFAULT_MIN_QUALITY = 0.48;

interface LoadedSource {
  drawable: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

async function loadImageSource(input: Blob): Promise<LoadedSource> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(input);
    return {
      drawable: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      cleanup: () => bitmap.close(),
    };
  }

  const objectUrl = URL.createObjectURL(input);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () =>
        reject(new Error('Não foi possível decodificar a imagem enviada.'));
      element.src = objectUrl;
    });

    return {
      drawable: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: StoredImageMimeType,
  quality: number,
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Falha ao codificar imagem no canvas.'));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality,
    );
  });
}

/**
 * Computes exact 4:3 center-crop coordinates and target dimensions.
 */
export function computeFourByThreeGeometry(
  sourceWidth: number,
  sourceHeight: number,
  maxWidth: number = DEFAULT_MAX_WIDTH,
): {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  targetWidth: number;
  targetHeight: number;
} {
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    throw new Error('Dimensões inválidas da imagem.');
  }

  const sourceAspect = sourceWidth / sourceHeight;
  let sx = 0;
  let sy = 0;
  let sw = sourceWidth;
  let sh = sourceHeight;

  if (sourceAspect > TARGET_ASPECT_RATIO) {
    // Wider than 4:3: crop left & right evenly
    sw = sourceHeight * TARGET_ASPECT_RATIO;
    sx = (sourceWidth - sw) / 2;
  } else if (sourceAspect < TARGET_ASPECT_RATIO) {
    // Taller than 4:3: crop top & bottom evenly
    sh = sourceWidth / TARGET_ASPECT_RATIO;
    sy = (sourceHeight - sh) / 2;
  }

  const clampedMaxWidth = Math.max(4, Math.floor(maxWidth / 4) * 4);
  const rawTargetWidth = Math.min(sw, clampedMaxWidth);
  // Snap width to multiple of 4 so height = width * 3 / 4 is an exact integer
  const targetWidth = Math.max(4, Math.round(rawTargetWidth / 4) * 4);
  const targetHeight = Math.round((targetWidth * 3) / 4);

  return { sx, sy, sw, sh, targetWidth, targetHeight };
}

/**
 * Compresses an uploaded image file/blob to a lightweight 4:3 WebP image.
 */
export async function compressImageToWebP(
  input: Blob,
  options: ImageCompressionOptions = {},
): Promise<CompressedImageResult> {
  if (input.size <= 0 || input.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error('A imagem deve ter no máximo 15 MB.');
  }
  if (input.type && !ALLOWED_UPLOAD_MIME_TYPES.includes(input.type.toLowerCase())) {
    throw new Error('Formato não suportado. Use JPEG, PNG, WebP ou HEIC.');
  }

  const maxWidth = options.maxWidth ?? DEFAULT_MAX_WIDTH;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const initialQuality = options.initialQuality ?? DEFAULT_INITIAL_QUALITY;
  const minQuality = options.minQuality ?? DEFAULT_MIN_QUALITY;

  const source = await loadImageSource(input);

  try {
    const { sx, sy, sw, sh, targetWidth, targetHeight } =
      computeFourByThreeGeometry(source.width, source.height, maxWidth);

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      throw new Error('Contexto 2D indisponível para compressão de imagem.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // Warm editorial neutral backing in case source had transparency
    ctx.fillStyle = '#F6F3EC';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(
      source.drawable,
      sx,
      sy,
      sw,
      sh,
      0,
      0,
      targetWidth,
      targetHeight,
    );

    const qualitySteps: number[] = [];
    for (let q = initialQuality; q >= minQuality; q -= 0.08) {
      qualitySteps.push(Number(q.toFixed(2)));
    }
    if (qualitySteps[qualitySteps.length - 1] !== minQuality) {
      qualitySteps.push(minQuality);
    }

    let preferredMime: StoredImageMimeType = 'image/webp';
    let bestBlob = await canvasToBlob(canvas, preferredMime, initialQuality);

    // If the browser silently ignored image/webp and returned PNG, fall back to JPEG
    if (bestBlob.type !== 'image/webp') {
      preferredMime = 'image/jpeg';
      bestBlob = await canvasToBlob(canvas, preferredMime, initialQuality);
    }

    for (const quality of qualitySteps.slice(1)) {
      if (bestBlob.size <= maxBytes) {
        break;
      }
      bestBlob = await canvasToBlob(canvas, preferredMime, quality);
    }

    const finalMime: StoredImageMimeType =
      bestBlob.type === 'image/webp' ||
      bestBlob.type === 'image/jpeg' ||
      bestBlob.type === 'image/png'
        ? bestBlob.type
        : preferredMime;

    return {
      blob: bestBlob,
      mimeType: finalMime,
      width: targetWidth,
      height: targetHeight,
      sizeBytes: bestBlob.size,
    };
  } finally {
    source.cleanup();
  }
}
