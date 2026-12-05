// Scan-safety heuristics, after artistic_qr's validate/scan_guard.dart. These are estimates;
// the authoritative check is the independent decode in src/validate.
import { luminance, parseHex } from './photo';
import { fillBase, type Design, type Scene } from './scene';
import { Role, type QrMatrix } from './types';

export interface Warning {
  level: 'warn' | 'error';
  message: string;
}

/** Approximate share of codewords each EC level can restore. */
const RECOVERY = { L: 0.07, M: 0.15, Q: 0.25, H: 0.3 } as const;

export function checkDesign(m: QrMatrix, d: Design, s: Scene, hasPhoto: boolean): Warning[] {
  const w: Warning[] = [];
  const fills = d.style.fg.kind === 'solid' ? [d.style.fg.color] : [d.style.fg.from, d.style.fg.to];
  const bgL = luminance(...parseHex(d.style.bg));
  if (fills.some((f) => bgL - luminance(...parseHex(f)) < 0.4)) {
    w.push({ level: 'error', message: 'The foreground must be clearly darker than the background. Most phone scanners don’t read light-on-dark codes.' });
  }
  if (d.mode !== 'plain' && !hasPhoto) w.push({ level: 'warn', message: 'Upload a photo to apply this style.' });
  if ((d.mode === 'halftone' || d.mode === 'blend') && d.ec !== 'H')
    w.push({ level: 'warn', message: `Photo styles hide part of every module. Use error correction H (currently ${d.ec}).` });
  if (d.mode === 'halftone' && m.version > 15)
    w.push({ level: 'warn', message: `Version ${m.version} is dense. Shorten the content or print it larger.` });
  if (s.logo) {
    let dataModules = 0;
    for (let i = 0; i < m.role.length; i++) if (m.role[i] === Role.Data) dataModules++;
    const damage = s.logo.knockedCount / dataModules;
    const cap = RECOVERY[d.ec];
    if (damage > cap * 0.8)
      w.push({ level: 'error', message: `The logo covers about ${Math.round(damage * 100)}% of the data, more than level ${d.ec} can reliably restore (about ${Math.round(cap * 100)}%).` });
    else if (damage > cap * 0.5)
      w.push({ level: 'warn', message: `The logo covers about ${Math.round(damage * 100)}% of the data, close to the ${d.ec} limit.` });
    if (s.logo.coversAlignment) w.push({ level: 'warn', message: 'The logo hides an alignment pattern. Some scanners may struggle.' });
  }
  if (fillBase(d.style.fg) === d.style.bg) w.push({ level: 'error', message: 'The foreground and background are the same colour.' });
  return w;
}
