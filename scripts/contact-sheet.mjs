import sharp from 'sharp';
import { readdirSync } from 'node:fs';
const dir = process.argv[2];
const files = readdirSync(dir).filter(f => f.endsWith(process.argv[3] ?? '.jpg'));
const T = +(process.argv[4] ?? 160), cols = +(process.argv[5] ?? 5), rows = Math.ceil(files.length / cols);
const comps = await Promise.all(files.map(async (f, i) => {
  const img = await sharp(`${dir}/${f}`).resize(T, T).composite([{ input: Buffer.from(`<svg width="${T}" height="22"><rect width="${T}" height="22" fill="black"/><text x="4" y="16" font-size="16" fill="white" font-family="sans-serif">${f}</text></svg>`), top: 0, left: 0 }]).toBuffer();
  return { input: img, left: (i % cols) * T, top: Math.floor(i / cols) * T };
}));
await sharp({ create: { width: cols * T, height: rows * T, channels: 3, background: '#fff' } }).composite(comps).jpeg({ quality: 70 }).toFile(`${dir}/../sheet.jpg`);
