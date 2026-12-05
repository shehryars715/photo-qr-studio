// One geometry source for both outputs: the scene is turned into filled path layers that the
// SVG writer emits as <path> and the canvas renderer draws with Path2D, so PNG and SVG match.
import { rgbCss } from './photo';
import type { EyeShape, ModuleShape, Scene } from './scene';
import type { RGB } from './types';

export interface Layer {
  /** 'fg' = the style's foreground fill (solid or gradient) */
  fill: 'fg' | string;
  d: string;
  /** coordinates are in sub-cells (1/3 module) instead of modules */
  sub?: boolean;
  evenOdd?: boolean;
}

const f = (v: number) => +v.toFixed(3);

export function modulePath(shape: ModuleShape, x: number, y: number): string {
  switch (shape) {
    case 'square':
      return `M${x} ${y}h1v1h-1z`;
    case 'circle': {
      const r = 0.45;
      return `M${f(x + 0.5 - r)} ${f(y + 0.5)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
    }
    case 'rounded':
      return roundRect(x + 0.05, y + 0.05, 0.9, 0.3);
    case 'diamond':
      return `M${f(x + 0.5)} ${y}L${x + 1} ${f(y + 0.5)}L${f(x + 0.5)} ${y + 1}L${x} ${f(y + 0.5)}z`;
  }
}

function roundRect(x: number, y: number, w: number, r: number): string {
  return (
    `M${f(x + r)} ${f(y)}h${f(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${f(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}` +
    `h${f(-(w - 2 * r))}a${r} ${r} 0 0 1 ${-r} ${-r}v${f(-(w - 2 * r))}a${r} ${r} 0 0 1 ${r} ${-r}z`
  );
}

function circle(cx: number, cy: number, r: number): string {
  return `M${f(cx - r)} ${f(cy)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
}

/** Shape outline of a w×w box, used for eyes and the logo clip. */
export function boxPath(shape: EyeShape, x: number, y: number, w: number, radius: number): string {
  if (shape === 'circle') return circle(x + w / 2, y + w / 2, w / 2);
  if (shape === 'rounded') return roundRect(x, y, w, radius);
  return `M${x} ${y}h${w}v${w}h${-w}z`;
}

function eyePath(shape: EyeShape, r: number, c: number): string {
  // outer ring (7×7 minus 5×5, even-odd) + 3×3 pupil
  return boxPath(shape, c, r, 7, 2) + boxPath(shape, c + 1, r + 1, 5, 1.4) + boxPath(shape, c + 2, r + 2, 3, 0.9);
}

/** 5 bits per channel: keeps PNG and SVG identical while bounding the number of colour groups. */
const quant = (v: number) => Math.min(255, Math.round(v / 8) * 8);
const quantCss = (c: RGB) => rgbCss([quant(c[0]), quant(c[1]), quant(c[2])]);

export function sceneLayers(s: Scene): Layer[] {
  const groups = new Map<string, string[]>();
  const add = (key: string, d: string) => {
    let g = groups.get(key);
    if (!g) groups.set(key, (g = []));
    g.push(d);
  };
  const layers: Layer[] = [];
  const n = s.size;

  // modules
  for (let i = 0; i < n * n; i++) {
    if (!s.drawModule[i]) continue;
    const r = (i / n) | 0, c = i % n;
    const color = s.moduleColor[i];
    add(color ? quantCss(color) : 'fg', modulePath(s.style.moduleShape, c, r));
  }
  for (const [key, parts] of groups) layers.push({ fill: key, d: parts.join('') });

  // halftone sub-cells, merged into horizontal runs per colour
  if (s.cells) {
    const { n: cn, dark, rgb, hasColor } = s.cells;
    const sub = new Map<string, string[]>();
    for (let y = 0; y < cn; y++) {
      let x = 0;
      while (x < cn) {
        const k = y * cn + x;
        if (!dark[k]) {
          x++;
          continue;
        }
        const key = hasColor?.[k] ? quantCss([rgb![k * 3], rgb![k * 3 + 1], rgb![k * 3 + 2]]) : 'fg';
        let len = 1;
        while (x + len < cn) {
          const j = k + len;
          if (!dark[j]) break;
          const kj = hasColor?.[j] ? quantCss([rgb![j * 3], rgb![j * 3 + 1], rgb![j * 3 + 2]]) : 'fg';
          if (kj !== key) break;
          len++;
        }
        let g = sub.get(key);
        if (!g) sub.set(key, (g = []));
        g.push(`M${x} ${y}h${len}v1h${-len}z`);
        x += len;
      }
    }
    for (const [key, parts] of sub) layers.push({ fill: key, d: parts.join(''), sub: true });
  }

  // finder patterns as vector eyes
  layers.push({ fill: 'fg', d: s.eyes.map(([r, c]) => eyePath(s.style.eyeShape, r, c)).join(''), evenOdd: true });
  return layers;
}

/** Gradient geometry in symbol units (0..size). */
export function gradientGeometry(s: Scene) {
  const fg = s.style.fg;
  const half = s.size / 2;
  if (fg.kind === 'linear') {
    const a = (fg.angle * Math.PI) / 180;
    const cos = Math.cos(a), sin = Math.sin(a);
    const L = half * (Math.abs(cos) + Math.abs(sin));
    return { kind: 'linear' as const, x1: half - cos * L, y1: half - sin * L, x2: half + cos * L, y2: half + sin * L };
  }
  return { kind: 'radial' as const, cx: half, cy: half, r: half * Math.SQRT2 };
}
