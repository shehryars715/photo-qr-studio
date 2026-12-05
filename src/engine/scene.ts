import { buildBlend, type BlendOptions } from './blend';
import { buildHalftone, type HalftoneCells, type HalftoneOptions } from './halftone';
import { layoutLogo, type LogoLayout, type LogoOptions } from './logo';
import { parseHex, samplePhoto } from './photo';
import { Role, type EcLevel, type Pixels, type QrMatrix, type RGB } from './types';

export type Mode = 'plain' | 'halftone' | 'blend' | 'logo';
export type ModuleShape = 'square' | 'circle' | 'rounded' | 'diamond';
export type EyeShape = 'square' | 'rounded' | 'circle';
export type Fill =
  | { kind: 'solid'; color: string }
  | { kind: 'linear'; from: string; to: string; angle: number }
  | { kind: 'radial'; from: string; to: string };

export interface Style {
  fg: Fill;
  bg: string;
  moduleShape: ModuleShape;
  eyeShape: EyeShape;
}

export interface Design {
  text: string;
  ec: EcLevel;
  mode: Mode;
  style: Style;
  halftone: HalftoneOptions;
  blend: BlendOptions;
  logo: LogoOptions;
}

export const QUIET = 4;

export interface Scene {
  size: number;
  quiet: number;
  style: Style;
  /** 1 = draw this module with the module shape */
  drawModule: Uint8Array;
  /** per-module colour override (blend mode) */
  moduleColor: (RGB | null)[];
  cells?: HalftoneCells;
  /** top-left module of each finder pattern */
  eyes: [number, number][];
  logo?: LogoLayout;
}

export const fillBase = (f: Fill): string => (f.kind === 'solid' ? f.color : f.from);

export function buildScene(m: QrMatrix, d: Design, photo: Pixels | null): Scene {
  const n = m.size;
  const drawModule = new Uint8Array(n * n);
  let moduleColor: (RGB | null)[] = new Array(n * n).fill(null);
  let cells: HalftoneCells | undefined;
  let logo: LogoLayout | undefined;

  if (d.mode === 'halftone' && photo) {
    cells = buildHalftone(m, samplePhoto(photo, n * 3), d.halftone);
  } else {
    if (d.mode === 'blend' && photo) moduleColor = buildBlend(m, samplePhoto(photo, n), parseHex(fillBase(d.style.fg)), d.blend);
    if (d.mode === 'logo' && photo) logo = layoutLogo(m, d.logo);
    for (let i = 0; i < n * n; i++) {
      if (!m.dark[i] || m.role[i] === Role.Finder) continue;
      if (logo?.knocked[i]) continue;
      drawModule[i] = 1;
    }
  }
  return { size: n, quiet: QUIET, style: d.style, drawModule, moduleColor, cells, eyes: [[0, 0], [0, n - 7], [n - 7, 0]], logo };
}
