import type { Pixels } from '../engine/types';

/**
 * "Small print, soft focus" copy: box-downscale by an integer factor, then a 3×3 box blur.
 * Used by the live validator and the tests.
 */
export function stress(p: Pixels, factor: number): Pixels {
  const w = Math.floor(p.width / factor), h = Math.floor(p.height / factor);
  const small = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let ch = 0; ch < 3; ch++) {
        let sum = 0;
        for (let dy = 0; dy < factor; dy++)
          for (let dx = 0; dx < factor; dx++) sum += p.data[((y * factor + dy) * p.width + x * factor + dx) * 4 + ch];
        small[(y * w + x) * 3 + ch] = sum / (factor * factor);
      }
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      for (let ch = 0; ch < 3; ch++) {
        let sum = 0, cnt = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const yy = y + dy, xx = x + dx;
            if (yy < 0 || xx < 0 || yy >= h || xx >= w) continue;
            sum += small[(yy * w + xx) * 3 + ch];
            cnt++;
          }
        data[(y * w + x) * 4 + ch] = sum / cnt;
      }
      data[(y * w + x) * 4 + 3] = 255;
    }
  return { width: w, height: h, data };
}
