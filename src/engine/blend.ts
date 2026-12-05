// Port of artistic_qr `_buildBlend` (lib/src/image/qr_image_renderer.dart, MIT © 2026 Light Code).
// Each dark data module takes the average photo colour beneath it; light modules are untouched.
import { clampLuminance, luminance, type PhotoGrid } from './photo';
import { Role, type QrMatrix, type RGB } from './types';

export interface BlendOptions {
  /** 0..1 how much of the photo colour replaces the foreground colour */
  opacity: number;
  /** darken photo colours to luminance <= 0.55 so modules stay dark */
  enforceContrast: boolean;
}

const WHITE_THRESHOLD = 0.92;

/** Returns an RGB per module (null = draw with the normal foreground fill). */
export function buildBlend(m: QrMatrix, photo: PhotoGrid, fg: RGB, o: BlendOptions): (RGB | null)[] {
  if (photo.n !== m.size) throw new Error('photo grid must be size');
  const out: (RGB | null)[] = new Array(m.size * m.size).fill(null);
  for (let i = 0; i < out.length; i++) {
    if (!m.dark[i] || m.role[i] !== Role.Data) continue;
    const l = photo.lum[i];
    if (Number.isNaN(l)) continue;
    let color: RGB = [photo.rgb[i * 3], photo.rgb[i * 3 + 1], photo.rgb[i * 3 + 2]];
    if (luminance(...color) >= WHITE_THRESHOLD) continue;
    if (o.enforceContrast) color = clampLuminance(color, 0.55);
    const a = o.opacity;
    out[i] = [fg[0] + (color[0] - fg[0]) * a, fg[1] + (color[1] - fg[1]) * a, fg[2] + (color[2] - fg[2]) * a];
  }
  return out;
}
