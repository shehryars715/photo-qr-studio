// Generates the sample gallery: real photos -> engine -> SVG -> PNG (librsvg via sharp),
// then decodes every PNG with zxing-wasm and keeps only codes that scan.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import { encode } from '../src/engine/encode';
import { buildScene, type Design } from '../src/engine/scene';
import { sceneToSvg } from '../src/engine/svg';
import { stress } from '../src/validate/stress';

const require = createRequire(import.meta.url);
const wasm = readFileSync(require.resolve('zxing-wasm/reader/zxing_reader.wasm'));
prepareZXingModule({ overrides: { wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) as ArrayBuffer } });

const URL = 'https://claude.ai';
const PX = 1024;
const OUT = process.argv[2] ?? 'public/samples';
const only = process.argv[3]?.split(',');

const base: Design = {
  text: URL,
  ec: 'H',
  mode: 'halftone',
  style: { fg: { kind: 'solid', color: '#14110f' }, bg: '#ffffff', moduleShape: 'square', eyeShape: 'circle' },
  halftone: { brightness: 0, dithering: true, colored: true },
  blend: { opacity: 1, enforceContrast: true },
  logo: { scale: 0.26, padding: 0.5, shape: 'circle' },
};
const variants: Record<string, (d: Design) => Design> = {
  color: (d) => d,
  bright: (d) => ({ ...d, halftone: { ...d.halftone, brightness: 0.2 } }),
  mono: (d) => ({ ...d, halftone: { ...d.halftone, colored: false } }),
  blend: (d) => ({ ...d, mode: 'blend', style: { ...d.style, moduleShape: 'circle' } }),
};

async function decode(data: Uint8ClampedArray, width: number, height: number) {
  const r = await readBarcodes({ data, width, height } as unknown as ImageData, { formats: ['QRCode'], tryHarder: true, tryInvert: false });
  return r.find((x) => x.isValid)?.text ?? null;
}

mkdirSync(OUT, { recursive: true });
const photos = JSON.parse(readFileSync('public/samples/photos/credits.json', 'utf8')) as { name: string; author: string; source: string }[];
const manifest: { file: string; photo: string; style: string; author: string; source: string; stressOk: boolean }[] = [];
for (const p of photos) {
  const { data, info } = await sharp(`public/samples/photos/${p.name}.jpg`).resize(800, 800, { fit: 'cover' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const pixels = { width: info.width, height: info.height, data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength) };
  for (const [vname, fn] of Object.entries(variants)) {
    if (only && !only.includes(`${p.name}-${vname}`)) continue;
    const d = fn(base);
    const m = encode(d.text, d.ec);
    const svg = sceneToSvg(buildScene(m, d, pixels), PX);
    const png = await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
    const raw = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const px = new Uint8ClampedArray(raw.data.buffer, raw.data.byteOffset, raw.data.byteLength);
    const full = await decode(px, raw.info.width, raw.info.height);
    const factor = Math.max(1, Math.round(PX / ((m.size + 8) * 4.5)));
    const s = stress({ width: raw.info.width, height: raw.info.height, data: px }, factor);
    const small = await decode(s.data, s.width, s.height);
    const file = `claude-${p.name}-${vname}.png`;
    console.log(`${file.padEnd(36)} full=${full === URL ? 'OK ' : 'FAIL'} small=${small === URL ? 'OK' : 'FAIL'}`);
    if (full !== URL) continue;
    writeFileSync(`${OUT}/${file}`, png);
    manifest.push({ file, photo: p.name, style: vname, author: p.author, source: p.source, stressOk: small === URL });
  }
}
writeFileSync(`${OUT}/manifest.json`, JSON.stringify(manifest, null, 2));
