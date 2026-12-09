// Art QR samples: an original illustration stays continuous and full-colour; the QR is drawn
// on top as small dots tinted from the art (darker shade for dark modules, lighter for light).
// Every output is decoded with zxing-wasm (full size + small-print stress) before it is kept.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import { encode } from '../src/engine/encode';
import { luminance } from '../src/engine/photo';
import { Role, type RGB } from '../src/engine/types';
import { stress } from '../src/validate/stress';

const require = createRequire(import.meta.url);
const wasm = readFileSync(require.resolve('zxing-wasm/reader/zxing_reader.wasm'));
prepareZXingModule({ overrides: { wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) as ArrayBuffer } });

const URL = 'https://claude.ai';
const PX = 1024;
const QUIET = 3;
const OUT = process.argv[2] ?? 'public/samples/art';
const only = process.argv[3]?.split(',');

// Warm editorial palette
const P = {
  ivory: '#F0EEE6', oat: '#E3DACC', clay: '#D97757', coral: '#EBA285', kraft: '#D4A27F',
  olive: '#788C5D', sage: '#A9B68C', sky: '#6A9BCC', mist: '#B8CFE4', fig: '#C46686',
  heather: '#CBCADB', ink: '#1F1E1C', cream: '#FAF9F5',
};

// ---- tiny seeded noise helpers for hand-drawn wobble ----
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
const f = (v: number) => v.toFixed(1);

/** Organic closed blob around (cx,cy) with radius r and wobble w. */
function blob(cx: number, cy: number, r: number, w: number, seed: number, sx = 1, sy = 1): string {
  const R = rng(seed);
  const k = 3 + Math.floor(R() * 3), ph = R() * 6.28, k2 = k + 2, ph2 = R() * 6.28;
  const pts: [number, number][] = [];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const rr = r * (1 + w * Math.sin(k * a + ph) + w * 0.5 * Math.sin(k2 * a + ph2));
    pts.push([cx + Math.cos(a) * rr * sx, cy + Math.sin(a) * rr * sy]);
  }
  return smoothClosed(pts);
}
function smoothClosed(p: [number, number][]): string {
  const n = p.length;
  let d = `M${f((p[0][0] + p[1][0]) / 2)},${f((p[0][1] + p[1][1]) / 2)}`;
  for (let i = 1; i <= n; i++) {
    const a = p[i % n], b = p[(i + 1) % n];
    d += `Q${f(a[0])},${f(a[1])} ${f((a[0] + b[0]) / 2)},${f((a[1] + b[1]) / 2)}`;
  }
  return d + 'Z';
}
/** Wobbly open stroke through control points. */
function line(pts: [number, number][], seed: number, jitter = 6): string {
  const R = rng(seed);
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    for (let t = 0; t < 1; t += 0.125) out.push([x0 + (x1 - x0) * t + (R() - 0.5) * jitter, y0 + (y1 - y0) * t + (R() - 0.5) * jitter]);
  }
  out.push(pts[pts.length - 1]);
  let d = `M${f(out[0][0])},${f(out[0][1])}`;
  for (let i = 1; i < out.length - 1; i++) d += `Q${f(out[i][0])},${f(out[i][1])} ${f((out[i][0] + out[i + 1][0]) / 2)},${f((out[i][1] + out[i + 1][1]) / 2)}`;
  return d + `L${f(out[out.length - 1][0])},${f(out[out.length - 1][1])}`;
}
/** Leaf shape from base (x,y) pointing at angle a (rad), length L. */
function leaf(x: number, y: number, a: number, L: number, wd: number): string {
  const c = Math.cos(a), s = Math.sin(a), nx = -s, ny = c;
  const tx = x + c * L, ty = y + s * L;
  const m1x = x + c * L * 0.5 + nx * wd, m1y = y + s * L * 0.5 + ny * wd;
  const m2x = x + c * L * 0.5 - nx * wd, m2y = y + s * L * 0.5 - ny * wd;
  return `M${f(x)},${f(y)}Q${f(m1x)},${f(m1y)} ${f(tx)},${f(ty)}Q${f(m2x)},${f(m2y)} ${f(x)},${f(y)}Z`;
}

// ---- artworks (original compositions) ----
type Art = { name: string; title: string; svg: () => string };

const seedling: Art = {
  name: 'seedling',
  title: 'Seedling at sunrise',
  svg: () => {
    const S = PX;
    const stem = line([[512, 820], [500, 700], [530, 590], [505, 470], [520, 360]], 11, 10);
    const leaves = [
      [505, 690, -2.55, 190, 55, P.olive], [522, 610, -0.45, 200, 58, P.sage], [508, 500, -2.75, 170, 48, P.sage],
      [516, 420, -0.6, 150, 44, P.olive], [520, 362, -1.75, 110, 34, P.olive],
    ] as const;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">
  <defs><linearGradient id="sky" x1="0" y1="0" x2="0.35" y2="1">
    <stop offset="0" stop-color="${P.mist}"/><stop offset="0.55" stop-color="${P.heather}"/><stop offset="1" stop-color="${P.coral}"/>
  </linearGradient></defs>
  <rect width="${S}" height="${S}" fill="url(#sky)"/>
  <path d="${blob(700, 300, 230, 0.05, 3)}" fill="${P.coral}"/>
  <path d="${blob(700, 300, 160, 0.06, 4)}" fill="${P.clay}"/>
  <path d="${blob(230, 230, 150, 0.12, 7, 1.4, 0.7)}" fill="${P.cream}" opacity="0.55"/>
  <path d="${blob(160, 420, 110, 0.14, 8, 1.5, 0.6)}" fill="${P.cream}" opacity="0.45"/>
  <path d="M0,700 C200,620 360,760 560,690 C760,620 880,700 1024,650 L1024,1024 L0,1024Z" fill="${P.sky}"/>
  <path d="M0,820 C220,760 420,860 640,800 C820,750 930,800 1024,780 L1024,1024 L0,1024Z" fill="${P.kraft}"/>
  <path d="${blob(512, 860, 150, 0.04, 21, 1.1, 0.55)}" fill="${P.fig}"/>
  <path d="M370,800 L654,800 L620,960 L404,960Z" fill="${P.clay}" stroke="${P.ink}" stroke-width="12" stroke-linejoin="round"/>
  <path d="M350,780 L674,780 L674,830 L350,830Z" fill="${P.coral}" stroke="${P.ink}" stroke-width="12" stroke-linejoin="round"/>
  ${leaves.map(([x, y, a, L, w, c]) => `<path d="${leaf(x, y, a, L, w)}" fill="${c}" stroke="${P.ink}" stroke-width="10" stroke-linejoin="round"/>`).join('\n  ')}
  <path d="${stem}" fill="none" stroke="${P.ink}" stroke-width="14" stroke-linecap="round"/>
  <path d="${line([[90, 150], [180, 120], [260, 160]], 5, 8)}" fill="none" stroke="${P.ink}" stroke-width="9" stroke-linecap="round"/>
  <path d="${line([[820, 560], [900, 530], [960, 560]], 6, 8)}" fill="none" stroke="${P.ink}" stroke-width="9" stroke-linecap="round"/>
  <circle cx="880" cy="140" r="16" fill="${P.fig}"/><circle cx="130" cy="560" r="12" fill="${P.clay}"/>
  <circle cx="930" cy="430" r="10" fill="${P.olive}"/>
</svg>`;
  },
};

const INK = (w: number) => `stroke="${P.ink}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
/** Full-bleed gradient background + body. */
function canvas(stops: string[], body: string, angle = [0, 0, 0.35, 1]): string {
  const st = stops.map((c, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PX}" height="${PX}" viewBox="0 0 ${PX} ${PX}">
  <defs><linearGradient id="bg" x1="${angle[0]}" y1="${angle[1]}" x2="${angle[2]}" y2="${angle[3]}">${st}</linearGradient></defs>
  <rect width="${PX}" height="${PX}" fill="url(#bg)"/>
  ${body}
</svg>`;
}
const cloud = (x: number, y: number, r: number, seed: number) => `<path d="${blob(x, y, r, 0.1, seed, 1.7, 0.55)}" fill="${P.cream}" opacity="0.6"/>`;

const mountains: Art = {
  name: 'mountains',
  title: 'Valley river',
  svg: () => canvas([P.mist, P.heather, P.coral], `
  <path d="${blob(300, 270, 130, 0.04, 31)}" fill="${P.clay}"/>
  ${cloud(760, 180, 120, 32)}${cloud(180, 430, 90, 33)}
  <path d="M-20,620 L200,330 L330,470 L470,280 L640,520 L800,330 L1044,600 L1044,1044 L-20,1044Z" fill="${P.fig}" ${INK(12)}/>
  <path d="M470,280 L420,360 L470,340 L520,370Z" fill="${P.cream}" ${INK(8)}/>
  <path d="M800,330 L750,400 L800,385 L850,410Z" fill="${P.cream}" ${INK(8)}/>
  <path d="M-20,700 C180,600 330,700 520,640 C720,580 860,660 1044,620 L1044,1044 L-20,1044Z" fill="${P.olive}" ${INK(12)}/>
  <path d="M-20,830 C200,770 420,860 620,800 C800,750 920,800 1044,780 L1044,1044 L-20,1044Z" fill="${P.kraft}" ${INK(12)}/>
  <path d="M470,650 C520,700 430,740 470,800 C520,870 380,920 440,1044 L620,1044 C560,930 680,880 610,800 C560,740 640,700 540,650Z" fill="${P.sky}" ${INK(12)}/>
  ${[[150, 700], [250, 740], [790, 690], [880, 720], [960, 700]].map(([x, y]) => `<path d="M${x},${y - 90} L${x - 38},${y} L${x + 38},${y}Z" fill="${P.sage}" ${INK(9)}/><path d="M${x},${y} L${x},${y + 25}" ${INK(9)}/>`).join('')}
  <path d="${line([[640, 150], [670, 135], [700, 150]], 34, 4)}" fill="none" ${INK(7)}/>
  <path d="${line([[560, 200], [585, 188], [610, 200]], 35, 4)}" fill="none" ${INK(7)}/>`),
};

const books: Art = {
  name: 'books',
  title: 'Reading nook',
  svg: () => canvas([P.coral, P.kraft, P.fig], `
  <rect x="560" y="90" width="380" height="380" rx="20" fill="${P.mist}" ${INK(14)}/>
  <path d="${blob(760, 330, 90, 0.04, 41)}" fill="${P.clay}"/>
  ${cloud(690, 190, 60, 42)}
  <path d="M750,90 L750,470 M560,280 L940,280" ${INK(12)}/>
  <path d="${blob(230, 260, 150, 0.15, 43, 1.1, 0.9)}" fill="${P.sage}"/>
  <path d="M-20,700 L1044,700 L1044,1044 L-20,1044Z" fill="${P.clay}" ${INK(14)}/>
  <path d="M-20,760 L1044,760" ${INK(8)}/>
  ${[[130, 600, 420, 100, P.sky, -2], [160, 500, 360, 100, P.olive, 3], [120, 410, 400, 90, P.fig, -1], [180, 320, 300, 90, P.kraft, 2]].map(([x, y, w, h, c, r]) => `<g transform="rotate(${r} ${(x as number) + (w as number) / 2} ${(y as number) + (h as number) / 2})"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${c}" ${INK(12)}/><path d="M${(x as number) + 30},${(y as number) + 18} L${(x as number) + 30},${(y as number) + (h as number) - 18}" stroke="${P.cream}" stroke-width="10" stroke-linecap="round"/></g>`).join('')}
  <path d="M660,520 L860,520 L840,700 L680,700Z" fill="${P.heather}" ${INK(12)}/>
  <path d="M858,560 C930,560 930,650 846,650" fill="none" ${INK(12)}/>
  <path d="${line([[720, 490], [705, 440], [730, 390]], 44, 8)}" fill="none" ${INK(8)}/>
  <path d="${line([[790, 490], [775, 430], [800, 370]], 45, 8)}" fill="none" ${INK(8)}/>
  <path d="${blob(900, 860, 80, 0.12, 46)}" fill="${P.olive}" ${INK(10)}/>`),
};

const constellation: Art = {
  name: 'constellation',
  title: 'Constellation of ideas',
  svg: () => {
    const R = rng(51);
    const nodes: [number, number, number, string][] = [];
    const cols = [P.clay, P.olive, P.sky, P.fig, P.kraft, P.coral];
    for (let i = 0; i < 14; i++) nodes.push([110 + R() * 800, 110 + R() * 800, 26 + R() * 34, cols[i % cols.length]]);
    const edges: string[] = [];
    for (let i = 0; i < nodes.length; i++) {
      const near = nodes.map((b, j) => [Math.hypot(b[0] - nodes[i][0], b[1] - nodes[i][1]), j]).sort((a, b) => a[0] - b[0]).slice(1, 3);
      for (const [, j] of near) edges.push(`<path d="${line([[nodes[i][0], nodes[i][1]], [nodes[j][0], nodes[j][1]]], i * 7 + j, 7)}" fill="none" ${INK(9)}/>`);
    }
    return canvas([P.sky, P.heather, P.coral, P.clay], `
  <path d="${blob(300, 330, 240, 0.12, 52)}" fill="${P.mist}" opacity="0.7"/>
  <path d="${blob(720, 690, 260, 0.1, 53)}" fill="${P.coral}" opacity="0.7"/>
  ${edges.join('')}
  ${nodes.map(([x, y, r, c]) => `<path d="${blob(x, y, r, 0.06, Math.round(x))}" fill="${c}" ${INK(9)}/>`).join('')}
  ${[[860, 140], [160, 880], [520, 520]].map(([x, y]) => `<path d="M${x - 22},${y} L${x + 22},${y} M${x},${y - 22} L${x},${y + 22}" ${INK(7)}/>`).join('')}`, [0, 0, 1, 1]);
  },
};

const sailboat: Art = {
  name: 'sailboat',
  title: 'Afternoon sail',
  svg: () => {
    const waves = [[560, P.sky], [680, '#4F7FB0'], [800, P.mist], [900, '#4F7FB0']] as const;
    return canvas([P.heather, P.coral, P.kraft], `
  <path d="${blob(740, 330, 150, 0.04, 61)}" fill="${P.clay}"/>
  ${cloud(250, 200, 110, 62)}${cloud(820, 130, 80, 63)}
  ${waves.map(([y, c], i) => `<path d="M-20,${y} ${Array.from({ length: 9 }, (_, k) => `Q${-20 + k * 130 + 65},${y - 40 + (i % 2) * 15} ${-20 + (k + 1) * 130},${y}`).join(' ')} L1044,1044 L-20,1044Z" fill="${c}" ${INK(11)}/>`).join('')}
  <path d="M300,600 L640,600 L590,680 L350,680Z" fill="${P.clay}" ${INK(12)}/>
  <path d="M470,600 L470,250" ${INK(12)}/>
  <path d="M480,270 L640,570 L480,570Z" fill="${P.cream}" ${INK(11)}/>
  <path d="M460,300 L330,570 L460,570Z" fill="${P.fig}" ${INK(11)}/>
  <path d="M470,250 L540,270 L470,290Z" fill="${P.olive}" ${INK(8)}/>
  <path d="${line([[120, 380], [150, 362], [180, 380]], 64, 4)}" fill="none" ${INK(7)}/>`);
  },
};

const balloon: Art = {
  name: 'balloon',
  title: 'Hot-air balloon',
  svg: () => canvas([P.mist, P.heather, P.coral], `
  ${cloud(200, 260, 120, 71)}${cloud(850, 520, 110, 72)}${cloud(780, 160, 70, 73)}
  <defs><clipPath id="bal"><path d="M512,130 C710,130 760,320 690,450 C650,520 570,560 560,610 L464,610 C454,560 374,520 334,450 C264,320 314,130 512,130Z"/></clipPath></defs>
  <g clip-path="url(#bal)">${[P.clay, P.kraft, P.fig, P.olive, P.sky, P.clay, P.coral].map((c, i) => `<rect x="${300 + i * 62}" y="100" width="62" height="540" fill="${c}"/>`).join('')}</g>
  <path d="M512,130 C710,130 760,320 690,450 C650,520 570,560 560,610 L464,610 C454,560 374,520 334,450 C264,320 314,130 512,130Z" fill="none" ${INK(13)}/>
  <path d="M512,130 C430,250 430,480 490,610 M512,130 C594,250 594,480 534,610" fill="none" ${INK(9)}/>
  <path d="M470,612 L478,690 M554,612 L546,690" ${INK(8)}/>
  <rect x="462" y="688" width="100" height="72" rx="10" fill="${P.kraft}" ${INK(12)}/>
  <path d="M-20,860 C200,780 380,880 560,830 C760,780 900,840 1044,800 L1044,1044 L-20,1044Z" fill="${P.olive}" ${INK(12)}/>
  <path d="M-20,950 C240,900 460,980 700,930 C860,900 960,930 1044,920 L1044,1044 L-20,1044Z" fill="${P.sage}" ${INK(12)}/>
  <path d="${line([[150, 560], [180, 542], [210, 560]], 74, 4)}" fill="none" ${INK(7)}/>
  <path d="${line([[230, 620], [255, 606], [280, 620]], 75, 4)}" fill="none" ${INK(7)}/>`),
};

const blooms: Art = {
  name: 'blooms',
  title: 'Garden blooms',
  svg: () => {
    const flower = (x: number, y: number, r: number, petal: string, mid: string, seed: number) => {
      const ps = Array.from({ length: 7 }, (_, i) => {
        const a = (i / 7) * Math.PI * 2 + seed;
        return `<path d="${blob(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.62, 0.08, seed * 10 + i)}" fill="${petal}" ${INK(8)}/>`;
      }).join('');
      return `<path d="${line([[x, y], [x + 10, y + 220], [x - 5, 1044]], seed, 10)}" fill="none" ${INK(12)}/>${ps}<circle cx="${x}" cy="${y}" r="${r * 0.6}" fill="${mid}" ${INK(8)}/>`;
    };
    return canvas([P.heather, P.mist, P.sage], `
  <path d="${blob(820, 200, 120, 0.04, 81)}" fill="${P.coral}"/>
  ${cloud(240, 160, 110, 82)}
  ${[[180, 640, -2.4], [340, 700, -0.7], [600, 660, -2.5], [760, 720, -0.6]].map(([x, y, a]) => `<path d="${leaf(x, y, a, 150, 45)}" fill="${P.olive}" ${INK(9)}/>`).join('')}
  ${flower(250, 420, 75, P.clay, P.kraft, 1)}
  ${flower(520, 330, 90, P.fig, P.cream, 2)}
  ${flower(800, 470, 70, P.sky, P.coral, 3)}
  ${flower(400, 640, 55, P.kraft, P.fig, 4)}
  ${flower(680, 720, 60, P.coral, P.olive, 5)}
  <path d="M-20,900 C200,860 420,930 640,890 C820,860 930,890 1044,880 L1044,1044 L-20,1044Z" fill="${P.olive}" ${INK(12)}/>`);
  },
};

const ARTS: Art[] = [seedling, mountains, books, constellation, sailboat, balloon, blooms];
/** Only user-approved scenes are published; the rest are candidates you can preview by name. */
const APPROVED = new Set(['seedling', 'mountains', 'books', 'constellation', 'sailboat', 'balloon', 'blooms']);

// ---- colour helpers ----
const hexRgb = (h: string): RGB => { const v = parseInt(h.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
const css = ([r, g, b]: RGB) => `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
/** Deepen a colour (keeping hue) until luminance <= max; near-neutral colours get a warm ink tint. */
function deepen(c: RGB, max: number): RGB {
  const sat = Math.max(...c) - Math.min(...c);
  const base: RGB = sat < 30 ? [ (c[0] + 60) / 2, (c[1] + 40) / 2, (c[2] + 34) / 2 ] : c;
  const mean = (base[0] + base[1] + base[2]) / 3;
  const boosted = base.map((v) => Math.max(0, Math.min(255, mean + (v - mean) * 2.6))) as RGB;
  const l = luminance(...boosted);
  if (l <= max) return boosted;
  const k = max / l;
  return [boosted[0] * k, boosted[1] * k, boosted[2] * k];
}
/** Lift a colour toward cream until luminance >= min. */
function lift(c: RGB, min: number): RGB {
  const cr = hexRgb(P.cream);
  for (let t = 0; t <= 1.0001; t += 0.02) {
    const m: RGB = [c[0] + (cr[0] - c[0]) * t, c[1] + (cr[1] - c[1]) * t, c[2] + (cr[2] - c[2]) * t];
    if (luminance(...m) >= min) return m;
  }
  return cr;
}

async function decode(data: Uint8ClampedArray, width: number, height: number) {
  const r = await readBarcodes({ data, width, height } as unknown as ImageData, { formats: ['QRCode'], tryHarder: true, tryInvert: false });
  return r.find((x) => x.isValid)?.text ?? null;
}

async function render(art: Art) {
  const m = encode(URL, 'H');
  const n = m.size;
  const mod = PX / (n + QUIET * 2);
  const artSvg = art.svg();
  const { data: ap } = await sharp(Buffer.from(artSvg)).resize(PX, PX).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (x: number, y: number): RGB => {
    // average a small window around the module centre
    let r = 0, g = 0, b = 0, c = 0;
    const R = Math.max(1, Math.floor(mod * 0.3));
    for (let yy = Math.max(0, Math.floor(y - R)); yy <= Math.min(PX - 1, y + R); yy += 2)
      for (let xx = Math.max(0, Math.floor(x - R)); xx <= Math.min(PX - 1, x + R); xx += 2) {
        const i = (yy * PX + xx) * 3; r += ap[i]; g += ap[i + 1]; b += ap[i + 2]; c++;
      }
    return [r / c, g / c, b / c];
  };

  const dots: string[] = [];
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      const i = r * n + c, role = m.role[i];
      if (role === Role.Finder || role === Role.Separator) continue;
      const cx = (c + QUIET + 0.5) * mod, cy = (r + QUIET + 0.5) * mod;
      const col = at(cx, cy);
      const dark = m.dark[i] === 1;
      const fill = dark ? deepen(col, 0.22) : lift(col, 0.86);
      const fn = role !== Role.Data;
      const s = (fn ? 0.62 : 0.5) * mod;
      dots.push(fn
        ? `<rect x="${f(cx - s / 2)}" y="${f(cy - s / 2)}" width="${f(s)}" height="${f(s)}" rx="${f(s * 0.3)}" fill="${css(fill)}"/>`
        : `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(s / 2)}" fill="${css(fill)}"/>`);
    }

  // coloured eyes: cream pad, deep ring, clay pupil
  const eyeCols = [[P.olive, P.clay], [P.clay, P.sky], [P.sky, P.fig]];
  const eyes = ([[0, 0], [0, n - 7], [n - 7, 0]] as const).map(([er, ec], ei) => {
    const x = (ec + QUIET) * mod, y = (er + QUIET) * mod, w = 7 * mod;
    const ringCol = css(deepen(hexRgb(eyeCols[ei][0]), 0.2));
    const pupil = css(deepen(hexRgb(eyeCols[ei][1]), 0.26));
    return `<rect x="${f(x - mod * 0.6)}" y="${f(y - mod * 0.6)}" width="${f(w + mod * 1.2)}" height="${f(w + mod * 1.2)}" rx="${f(mod * 2.4)}" fill="${P.cream}"/>
  <rect x="${f(x + mod / 2)}" y="${f(y + mod / 2)}" width="${f(w - mod)}" height="${f(w - mod)}" rx="${f(mod * 1.9)}" fill="none" stroke="${ringCol}" stroke-width="${f(mod)}"/>
  <rect x="${f(x + 2 * mod)}" y="${f(y + 2 * mod)}" width="${f(3 * mod)}" height="${f(3 * mod)}" rx="${f(mod * 0.9)}" fill="${pupil}"/>`;
  });

  const inner = artSvg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${PX}" height="${PX}" viewBox="0 0 ${PX} ${PX}">
  <g>${inner}</g>
  ${dots.join('')}
  ${eyes.join('\n  ')}
</svg>`;
  const png = await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
  const raw = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = new Uint8ClampedArray(raw.data.buffer, raw.data.byteOffset, raw.data.byteLength);
  const full = await decode(px, raw.info.width, raw.info.height);
  const factor = Math.max(1, Math.round(PX / ((n + 8) * 4.5)));
  const s = stress({ width: raw.info.width, height: raw.info.height, data: px }, factor);
  const small = await decode(s.data, s.width, s.height);
  return { png, full: full === URL, small: small === URL, version: m.version };
}

mkdirSync(OUT, { recursive: true });
const manifest: { name: string; file: string; source: string; title: string; stressOk: boolean }[] = [];
for (const art of ARTS) {
  if (only ? !only.includes(art.name) : !APPROVED.has(art.name)) continue;
  const r = await render(art);
  console.log(`${art.name.padEnd(14)} v${r.version} full=${r.full ? 'OK ' : 'FAIL'} small=${r.small ? 'OK' : 'FAIL'}`);
  if (!r.full) continue;
  writeFileSync(`${OUT}/art-${art.name}.png`, r.png);
  // the plain illustration (no code) is what the editor loads when the sample is picked
  await sharp(Buffer.from(art.svg())).resize(800, 800).png({ compressionLevel: 9 }).toFile(`${OUT}/src-${art.name}.png`);
  if (APPROVED.has(art.name)) manifest.push({ name: art.name, file: `art-${art.name}.png`, source: `src-${art.name}.png`, title: art.title, stressOk: r.small });
}
if (!only) writeFileSync(`${OUT}/manifest.json`, JSON.stringify(manifest, null, 2));
