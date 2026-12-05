import { boxPath, gradientGeometry, sceneLayers, type Layer } from './layers';
import type { Scene } from './scene';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function fgStyle(ctx: Ctx, s: Scene, k: number): string | CanvasGradient {
  const fg = s.style.fg;
  if (fg.kind === 'solid') return fg.color;
  const g = gradientGeometry(s);
  const grad =
    g.kind === 'linear'
      ? ctx.createLinearGradient(g.x1 * k, g.y1 * k, g.x2 * k, g.y2 * k)
      : ctx.createRadialGradient(g.cx * k, g.cy * k, 0, g.cx * k, g.cy * k, g.r * k);
  grad.addColorStop(0, fg.from);
  grad.addColorStop(1, fg.to);
  return grad;
}

/** Draws the scene filling a px×px canvas. `logo` is the decoded photo for logo mode. */
export function drawScene(ctx: Ctx, s: Scene, px: number, logo?: CanvasImageSource & { width: number; height: number }, layers?: Layer[]) {
  const total = s.size + 2 * s.quiet;
  const u = px / total;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = s.style.bg;
  ctx.fillRect(0, 0, px, px);
  ctx.setTransform(u, 0, 0, u, s.quiet * u, s.quiet * u);
  for (const l of layers ?? sceneLayers(s)) {
    ctx.save();
    if (l.sub) ctx.scale(1 / 3, 1 / 3);
    ctx.fillStyle = l.fill === 'fg' ? fgStyle(ctx, s, l.sub ? 3 : 1) : l.fill;
    ctx.fill(new Path2D(l.d), l.evenOdd ? 'evenodd' : 'nonzero');
    ctx.restore();
  }
  if (s.logo && logo) {
    const { x, y, w } = s.logo;
    ctx.save();
    ctx.clip(new Path2D(boxPath(s.logo.shape, x, y, w, w * 0.18)));
    // centre-crop ("cover") the image into the square
    const side = Math.min(logo.width, logo.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(logo, (logo.width - side) / 2, (logo.height - side) / 2, side, side, x, y, w, w);
    ctx.restore();
  }
  ctx.restore();
}
