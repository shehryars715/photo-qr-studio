import { describe, expect, it } from 'vitest';
import { encode } from '../src/engine/encode';
import { checkDesign } from '../src/engine/guard';
import { buildHalftone } from '../src/engine/halftone';
import { samplePhoto } from '../src/engine/photo';
import { alignmentCentres } from '../src/engine/roles';
import { buildScene, type Design } from '../src/engine/scene';
import { sceneToSvg } from '../src/engine/svg';
import { Role, type EcLevel } from '../src/engine/types';
import { decode, makePhoto, rasterize, stress } from './helpers';

const URL_PAYLOAD = 'https://example.com/menu?table=12';

const base = (over: Partial<Design> = {}): Design => ({
  text: URL_PAYLOAD,
  ec: 'H',
  mode: 'halftone',
  style: { fg: { kind: 'solid', color: '#111111' }, bg: '#ffffff', moduleShape: 'square', eyeShape: 'square' },
  halftone: { brightness: 0, dithering: true, colored: false },
  blend: { opacity: 1, enforceContrast: true },
  logo: { scale: 0.22, padding: 0.5, shape: 'rounded' },
  ...over,
});

describe('role map', () => {
  // Data-module counts = codewords*8 + remainder bits (ISO/IEC 18004 Table 1)
  const expected: Record<number, number> = { 1: 208, 2: 359, 7: 1568, 10: 2768, 14: 4651, 40: 29648 };
  for (const [v, count] of Object.entries(expected)) {
    it(`version ${v} has ${count} data modules`, () => {
      let text = 'x';
      let m = encode(text, 'L', +v);
      while (m.version !== +v) m = encode((text += 'x'), 'L', +v);
      expect(Array.from(m.role).filter((r) => r === Role.Data).length).toBe(count);
    });
  }

  it('timing and alignment patterns match the encoder output', () => {
    for (const v of [2, 7, 15, 32]) {
      const m = encode('test', 'M', v);
      const n = m.size;
      for (let i = 8; i < n - 8; i++) {
        if (m.role[6 * n + i] === Role.Timing) expect(m.dark[6 * n + i]).toBe(i % 2 === 0 ? 1 : 0);
      }
      for (const [r, c] of alignmentCentres(v)) {
        expect(m.dark[r * n + c]).toBe(1);
        expect(m.dark[(r - 1) * n + c]).toBe(0);
        expect(m.dark[(r - 2) * n + c]).toBe(1);
      }
      expect(m.dark[(n - 8) * n + 8]).toBe(1); // dark module
    }
  });
});

describe('halftone', () => {
  it('every data module centre sub-cell equals its data bit', () => {
    const m = encode(URL_PAYLOAD, 'H');
    for (const dithering of [true, false])
      for (const brightness of [-0.8, 0, 0.8]) {
        const cells = buildHalftone(m, samplePhoto(makePhoto('noise'), m.size * 3), { brightness, dithering, colored: true });
        for (let r = 0; r < m.size; r++)
          for (let c = 0; c < m.size; c++) {
            const i = r * m.size + c;
            if (m.role[i] === Role.Finder || m.role[i] === Role.Separator) continue;
            expect(cells.dark[(r * 3 + 1) * cells.n + c * 3 + 1]).toBe(m.dark[i]);
          }
      }
  });
});

describe('round trip: render -> independent decode (zxing-wasm)', () => {
  const photos = ['gradient', 'portrait', 'noise', 'color'] as const;
  const cases: [string, Partial<Design>][] = [
    ['plain', { mode: 'plain' }],
    ['halftone dither', { mode: 'halftone' }],
    ['halftone threshold', { mode: 'halftone', halftone: { brightness: 0, dithering: false, colored: false } }],
    ['halftone colored bright', { mode: 'halftone', halftone: { brightness: 0.4, dithering: true, colored: true } }],
    ['halftone dark', { mode: 'halftone', halftone: { brightness: -0.4, dithering: true, colored: false } }],
    ['blend', { mode: 'blend' }],
    ['logo', { mode: 'logo' }],
  ];
  for (const [name, over] of cases)
    for (const kind of photos)
      it(`${name} / ${kind}`, async () => {
        const d = base(over);
        const m = encode(d.text, d.ec);
        const s = buildScene(m, d, makePhoto(kind));
        expect(await decode(rasterize(s))).toBe(d.text);
      });

  it('plain codes decode at every EC level with Unicode text', async () => {
    for (const ec of ['L', 'M', 'Q', 'H'] as EcLevel[]) {
      const d = base({ mode: 'plain', ec, text: 'Café ☕ — 東京 ✓' });
      const s = buildScene(encode(d.text, ec), d, null);
      expect(await decode(rasterize(s))).toBe(d.text);
    }
  });

  it('reports the stress-pass rate (small print + blur)', async () => {
    let ok = 0, total = 0;
    for (const kind of photos)
      for (const mode of ['halftone', 'blend'] as const) {
        const d = base({ mode });
        const s = buildScene(encode(d.text, d.ec), d, makePhoto(kind));
        total++;
        if ((await decode(stress(rasterize(s, 3), 3))) === d.text) ok++;
      }
    console.log(`stress pass: ${ok}/${total}`);
    expect(total).toBeGreaterThan(0);
  });
});

describe('guard and svg', () => {
  it('flags light-on-dark and low EC', () => {
    const d = base({ ec: 'M', style: { ...base().style, fg: { kind: 'solid', color: '#eeeeee' }, bg: '#111111' } });
    const m = encode(d.text, d.ec);
    const w = checkDesign(m, d, buildScene(m, d, makePhoto('gradient')), true);
    expect(w.some((x) => x.level === 'error')).toBe(true);
    expect(w.some((x) => x.message.includes('error correction H'))).toBe(true);
  });

  it('emits a well-formed SVG with gradients', () => {
    const d = base({ style: { ...base().style, fg: { kind: 'linear', from: '#102030', to: '#503010', angle: 45 } } });
    const svg = sceneToSvg(buildScene(encode(d.text, d.ec), d, makePhoto('portrait')), 512);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('linearGradient id="fg3"');
    expect(svg.endsWith('</svg>')).toBe(true);
  });
});
