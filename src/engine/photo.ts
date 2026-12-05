import type { Pixels, RGB } from './types';

/**
 * Photo sampled onto an N×N grid that "covers" the QR symbol (centre-crop),
 * mirroring artistic_qr's ResolvedQrImage.symbolToImage + averageColor/averageLuminance.
 */
export interface PhotoGrid {
  n: number;
  /** 0..1 luminance (0.299/0.587/0.114), NaN where the photo is mostly transparent */
  lum: Float32Array;
  /** 0..255 RGB, alpha-weighted average */
  rgb: Float32Array;
}

export const luminance = (r: number, g: number, b: number) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;

export function samplePhoto(photo: Pixels, n: number): PhotoGrid {
  const { width: w, height: h, data } = photo;
  // centre-cropped square ("cover")
  const side = Math.min(w, h);
  const ox = (w - side) / 2;
  const oy = (h - side) / 2;
  const step = side / n;
  const lum = new Float32Array(n * n);
  const rgb = new Float32Array(n * n * 3);

  for (let gy = 0; gy < n; gy++) {
    let y0 = Math.floor(oy + gy * step);
    let y1 = Math.max(y0 + 1, Math.floor(oy + (gy + 1) * step));
    y0 = Math.min(y0, h - 1);
    y1 = Math.min(y1, h);
    for (let gx = 0; gx < n; gx++) {
      let x0 = Math.floor(ox + gx * step);
      let x1 = Math.max(x0 + 1, Math.floor(ox + (gx + 1) * step));
      x0 = Math.min(x0, w - 1);
      x1 = Math.min(x1, w);
      let r = 0, g = 0, b = 0, a = 0, count = 0;
      for (let y = y0; y < y1; y++) {
        let i = (y * w + x0) * 4;
        for (let x = x0; x < x1; x++, i += 4) {
          const al = data[i + 3];
          r += data[i] * al;
          g += data[i + 1] * al;
          b += data[i + 2] * al;
          a += al;
          count++;
        }
      }
      const k = gy * n + gx;
      // "mostly transparent" (as in artistic_qr's averageColor) -> no sample
      if (a < count * 255 * 0.5) {
        lum[k] = NaN;
        continue;
      }
      r /= a; g /= a; b /= a;
      rgb[k * 3] = r;
      rgb[k * 3 + 1] = g;
      rgb[k * 3 + 2] = b;
      lum[k] = luminance(r, g, b);
    }
  }
  return { n, lum, rgb };
}

/** Scales a colour down so its luminance is at most `max` (artistic_qr `_clampLuminance`). */
export function clampLuminance([r, g, b]: RGB, max: number): RGB {
  const l = luminance(r, g, b);
  if (l <= max || l === 0) return [r, g, b];
  const k = max / l;
  return [r * k, g * k, b * k];
}

export const rgbCss = ([r, g, b]: RGB) => `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;

export function parseHex(hex: string): RGB {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [0, 0, 0];
  const v = parseInt(m[1], 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
