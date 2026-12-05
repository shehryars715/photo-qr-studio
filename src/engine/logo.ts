// Port of artistic_qr `QrLogoMode` (MIT © 2026 Light Code): a centred image, with the
// data modules whose centres fall inside the (padded) logo area knocked out.
import { Role, type QrMatrix } from './types';

export type LogoShape = 'square' | 'rounded' | 'circle';

export interface LogoOptions {
  /** fraction of the symbol width, max 0.3 */
  scale: number;
  /** padding around the image, in modules */
  padding: number;
  shape: LogoShape;
}

export interface LogoLayout {
  /** image rect, module units relative to the symbol origin */
  x: number;
  y: number;
  w: number;
  h: number;
  pad: number;
  shape: LogoShape;
  knocked: Uint8Array;
  knockedCount: number;
  coversAlignment: boolean;
}

export function layoutLogo(m: QrMatrix, o: LogoOptions): LogoLayout {
  const scale = Math.min(0.3, Math.max(0.05, o.scale));
  const w = m.size * scale;
  const x = (m.size - w) / 2;
  const lo = x - o.padding;
  const hi = x + w + o.padding;
  const knocked = new Uint8Array(m.size * m.size);
  let knockedCount = 0;
  let coversAlignment = false;
  for (let r = 0; r < m.size; r++)
    for (let c = 0; c < m.size; c++) {
      const cx = c + 0.5, cy = r + 0.5;
      if (cx < lo || cx > hi || cy < lo || cy > hi) continue;
      const i = r * m.size + c;
      if (m.role[i] === Role.Data) {
        knocked[i] = 1;
        knockedCount++;
      } else if (m.role[i] === Role.Alignment) coversAlignment = true;
    }
  return { x, y: x, w, h: w, pad: o.padding, shape: o.shape, knocked, knockedCount, coversAlignment };
}
