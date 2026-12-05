import { boxPath, gradientGeometry, sceneLayers } from './layers';
import type { Scene } from './scene';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function gradientDef(s: Scene, id: string, k: number): string {
  const fg = s.style.fg;
  if (fg.kind === 'solid') return '';
  const g = gradientGeometry(s);
  const stops = `<stop offset="0" stop-color="${esc(fg.from)}"/><stop offset="1" stop-color="${esc(fg.to)}"/>`;
  if (g.kind === 'linear')
    return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${g.x1 * k}" y1="${g.y1 * k}" x2="${g.x2 * k}" y2="${g.y2 * k}">${stops}</linearGradient>`;
  return `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${g.cx * k}" cy="${g.cy * k}" r="${g.r * k}">${stops}</radialGradient>`;
}

/** @param logoHref data: URL of the logo image (logo mode only) */
export function sceneToSvg(s: Scene, sizePx: number, logoHref?: string): string {
  const total = s.size + 2 * s.quiet;
  const fg = s.style.fg;
  const fgRef = (sub: boolean) => (fg.kind === 'solid' ? esc(fg.color) : `url(#${sub ? 'fg3' : 'fg'})`);
  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${total} ${total}">`,
    `<defs>${gradientDef(s, 'fg', 1)}${gradientDef(s, 'fg3', 3)}</defs>`,
    `<rect width="${total}" height="${total}" fill="${esc(s.style.bg)}"/>`,
    `<g transform="translate(${s.quiet} ${s.quiet})">`,
  ];
  for (const l of sceneLayers(s)) {
    const fill = l.fill === 'fg' ? fgRef(!!l.sub) : l.fill;
    const attrs = `fill="${fill}"${l.evenOdd ? ' fill-rule="evenodd"' : ''}${l.sub ? ' shape-rendering="crispEdges"' : ''}`;
    out.push(l.sub ? `<g transform="scale(${1 / 3})"><path ${attrs} d="${l.d}"/></g>` : `<path ${attrs} d="${l.d}"/>`);
  }
  if (s.logo && logoHref) {
    const { x, y, w } = s.logo;
    out.push(
      `<clipPath id="logoClip"><path d="${boxPath(s.logo.shape, x, y, w, w * 0.18)}"/></clipPath>`,
      `<image href="${esc(logoHref)}" x="${x}" y="${y}" width="${w}" height="${w}" preserveAspectRatio="xMidYMid slice" clip-path="url(#logoClip)"/>`,
    );
  }
  out.push('</g></svg>');
  return out.join('');
}
