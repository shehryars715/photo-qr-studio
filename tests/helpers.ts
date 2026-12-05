import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import { parseHex } from '../src/engine/photo';
import { fillBase, type Scene } from '../src/engine/scene';
import type { Pixels } from '../src/engine/types';

const require = createRequire(import.meta.url);
const wasm = readFileSync(require.resolve('zxing-wasm/reader/zxing_reader.wasm'));
prepareZXingModule({ overrides: { wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) as ArrayBuffer } });

/** Deterministic PRNG for procedural test photos (no third-party images). */
export function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

export function makePhoto(kind: 'gradient' | 'portrait' | 'noise' | 'color', w = 400, h = 300): Pixels {
  const data = new Uint8ClampedArray(w * h * 4);
  const rand = rng(42);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let r: number, g: number, b: number;
      if (kind === 'gradient') r = g = b = (x / w) * 255;
      else if (kind === 'portrait') {
        const d = Math.hypot(x - w / 2, y - h * 0.45) / (h * 0.3);
        r = g = b = d < 1 ? 40 + d * 60 : 225;
      } else if (kind === 'noise') r = g = b = rand() * 255;
      else {
        r = (x / w) * 255;
        g = (y / h) * 255;
        b = 255 - r / 2;
      }
      data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
    }
  return { width: w, height: h, data };
}

/**
 * Minimal test rasterizer (squares only): modules, halftone sub-cells and square eyes,
 * drawn straight from the scene. `cell` = pixels per sub-cell (module = 3*cell).
 */
export function rasterize(s: Scene, cell = 3): Pixels {
  const mod = cell * 3;
  const total = (s.size + 2 * s.quiet) * mod;
  const data = new Uint8ClampedArray(total * total * 4);
  const bg = parseHex(s.style.bg);
  const fg = parseHex(fillBase(s.style.fg));
  for (let i = 0; i < total * total; i++) data.set([bg[0], bg[1], bg[2], 255], i * 4);
  const rect = (x: number, y: number, w: number, h: number, c: number[]) => {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) data.set([c[0], c[1], c[2]], (yy * total + xx) * 4);
  };
  const o = s.quiet * mod;
  for (let i = 0; i < s.size * s.size; i++) {
    if (!s.drawModule[i]) continue;
    const r = (i / s.size) | 0, c = i % s.size;
    rect(o + c * mod, o + r * mod, mod, mod, s.moduleColor[i] ?? fg);
  }
  if (s.cells) {
    const { n, dark, rgb, hasColor } = s.cells;
    for (let k = 0; k < n * n; k++) {
      if (!dark[k]) continue;
      const color = hasColor?.[k] ? [rgb![k * 3], rgb![k * 3 + 1], rgb![k * 3 + 2]] : fg;
      rect(o + (k % n) * cell, o + ((k / n) | 0) * cell, cell, cell, color);
    }
  }
  for (const [r, c] of s.eyes) {
    const x = o + c * mod, y = o + r * mod;
    rect(x, y, 7 * mod, 7 * mod, fg);
    rect(x + mod, y + mod, 5 * mod, 5 * mod, bg);
    rect(x + 2 * mod, y + 2 * mod, 3 * mod, 3 * mod, fg);
  }
  if (s.logo) {
    const { x, w } = s.logo;
    const rand = rng(7);
    const px = Math.round(o + x * mod), pw = Math.round(w * mod);
    for (let yy = px; yy < px + pw; yy++) for (let xx = px; xx < px + pw; xx++) {
      const v = rand() * 255;
      data.set([v, v, v], (yy * total + xx) * 4);
    }
  }
  return { width: total, height: total, data };
}

export { stress } from '../src/validate/stress';

export async function decode(p: Pixels): Promise<string | null> {
  const res = await readBarcodes(p as unknown as ImageData, { formats: ['QRCode'], tryHarder: true, tryInvert: false, maxNumberOfSymbols: 1 });
  return res.find((r) => r.isValid)?.text ?? null;
}
