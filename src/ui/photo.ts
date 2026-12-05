import type { Pixels } from '../engine/types';

export interface LoadedPhoto {
  name: string;
  /** downscaled image used for drawing (logo mode) */
  canvas: HTMLCanvasElement;
  /** RGBA of the downscaled image, for sampling */
  pixels: Pixels;
  /** data URL embedded in SVG exports */
  dataUrl: string;
}

const MAX_SIDE = 1024;

/** Decodes an uploaded file locally (never uploaded) and scales it to at most 1024px. */
export async function loadPhoto(file: File): Promise<LoadedPhoto> {
  if (!file.type.startsWith('image/')) throw new Error('That file is not an image.');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('This browser can’t decode that image format. Try a JPEG, PNG or WebP.');
  }
  const k = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * k));
  canvas.height = Math.max(1, Math.round(bitmap.height * k));
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const keepAlpha = file.type === 'image/png' || file.type === 'image/webp' || file.type === 'image/svg+xml' || file.type === 'image/gif';
  return {
    name: file.name,
    canvas,
    pixels: { width: img.width, height: img.height, data: img.data },
    dataUrl: keepAlpha ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.9),
  };
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
