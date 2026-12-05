// Port of artistic_qr `buildHalftoneGrid` (lib/src/image/qr_image_renderer.dart, MIT © 2026 Light Code).
// Each module becomes 3×3 sub-cells. The centre sub-cell always carries the real data bit;
// non-data function modules stay solid; finders are left empty here and drawn as vector eyes.
import { clampLuminance, type PhotoGrid } from './photo';
import { Role, type QrMatrix } from './types';

export interface HalftoneOptions {
  /** -1..1, positive = lighter image */
  brightness: number;
  /** Floyd–Steinberg error diffusion */
  dithering: boolean;
  /** dark sub-cells take the photo colour (luminance clamped to <= 0.4) */
  colored: boolean;
}

export interface HalftoneCells {
  /** sub-cells per side (= size * 3) */
  n: number;
  dark: Uint8Array;
  /** per sub-cell RGB for dark cells when colored; 0,0,0,0 alpha-less entries mean "use foreground" */
  rgb?: Uint8ClampedArray;
  hasColor?: Uint8Array;
}

const FREE = 0, FORCE_DARK = 1, FORCE_LIGHT = 2, EYE = 3;

export function buildHalftone(m: QrMatrix, photo: PhotoGrid, o: HalftoneOptions): HalftoneCells {
  const n = m.size * 3;
  if (photo.n !== n) throw new Error('photo grid must be size*3');
  const forced = new Uint8Array(n * n);
  const buf = new Float32Array(n * n);
  // Brightness as a tone shift: equivalent to artistic_qr's `threshold = 0.5 - brightness*0.4`
  // without dithering, and still meaningful with dithering.
  const shift = o.brightness * 0.4;

  for (let y = 0; y < n; y++) {
    const r = (y / 3) | 0, sr = y % 3;
    for (let x = 0; x < n; x++) {
      const c = (x / 3) | 0, sc = x % 3;
      const k = y * n + x;
      const mi = r * m.size + c;
      const role = m.role[mi];
      const moduleDark = m.dark[mi] === 1;
      const l = photo.lum[k];
      if (role === Role.Finder || role === Role.Separator) forced[k] = EYE;
      else if (role !== Role.Data || (sr === 1 && sc === 1) || Number.isNaN(l)) forced[k] = moduleDark ? FORCE_DARK : FORCE_LIGHT;
      else forced[k] = FREE;
      buf[k] = Number.isNaN(l) ? NaN : Math.min(1, Math.max(0, l + shift));
    }
  }

  const dark = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const k = y * n + x;
      const f = forced[k];
      const v = buf[k];
      let out: boolean;
      if (f === EYE) out = false;
      else if (f === FORCE_DARK) out = true;
      else if (f === FORCE_LIGHT) out = false;
      else out = v < 0.5;
      dark[k] = out ? 1 : 0;
      // Deviation from artistic_qr (documented fix): forced sub-cells also diffuse their error,
      // so the surrounding dither compensates for the fixed data pixels.
      if (o.dithering && f !== EYE && !Number.isNaN(v)) {
        const err = v - (out ? 0 : 1);
        const spread = (xx: number, yy: number, w: number) => {
          if (xx < 0 || xx >= n || yy >= n) return;
          const j = yy * n + xx;
          if (forced[j] === EYE || Number.isNaN(buf[j])) return;
          buf[j] += err * w;
        };
        spread(x + 1, y, 7 / 16);
        spread(x - 1, y + 1, 3 / 16);
        spread(x, y + 1, 5 / 16);
        spread(x + 1, y + 1, 1 / 16);
      }
    }
  }

  const result: HalftoneCells = { n, dark };
  if (o.colored) {
    const rgb = new Uint8ClampedArray(n * n * 3);
    const hasColor = new Uint8Array(n * n);
    for (let k = 0; k < n * n; k++) {
      if (!dark[k] || Number.isNaN(photo.lum[k])) continue;
      const [r, g, b] = clampLuminance([photo.rgb[k * 3], photo.rgb[k * 3 + 1], photo.rgb[k * 3 + 2]], 0.4);
      rgb[k * 3] = r;
      rgb[k * 3 + 1] = g;
      rgb[k * 3 + 2] = b;
      hasColor[k] = 1;
    }
    result.rgb = rgb;
    result.hasColor = hasColor;
  }
  return result;
}
