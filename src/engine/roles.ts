import { Role } from './types';

/** Alignment pattern centre coordinates per version (ISO/IEC 18004 Annex E). Index = version - 1. */
const ALIGNMENT: number[][] = [
  [],
  [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
  [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54], [6, 32, 58], [6, 34, 62],
  [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74], [6, 30, 54, 78], [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90],
  [6, 28, 50, 72, 94], [6, 26, 50, 74, 98], [6, 30, 54, 78, 102], [6, 28, 54, 80, 106], [6, 32, 58, 84, 110], [6, 30, 58, 86, 114], [6, 34, 62, 90, 118],
  [6, 26, 50, 74, 98, 122], [6, 30, 54, 78, 102, 126], [6, 26, 52, 78, 104, 130], [6, 30, 56, 82, 108, 134], [6, 34, 60, 86, 112, 138], [6, 30, 58, 86, 114, 142], [6, 34, 62, 90, 118, 146],
  [6, 30, 54, 78, 102, 126, 150], [6, 24, 50, 76, 102, 128, 154], [6, 28, 54, 80, 106, 132, 158], [6, 32, 58, 84, 110, 136, 162], [6, 26, 54, 82, 110, 138, 166], [6, 30, 58, 86, 114, 142, 170],
];

export function alignmentCentres(version: number): [number, number][] {
  const pos = ALIGNMENT[version - 1];
  const n = 17 + 4 * version;
  const out: [number, number][] = [];
  for (const r of pos)
    for (const c of pos) {
      // skip the three that would overlap finder patterns
      if ((r < 9 && c < 9) || (r < 9 && c > n - 10) || (r > n - 10 && c < 9)) continue;
      out.push([r, c]);
    }
  return out;
}

/** Tags every module with its structural role. */
export function buildRoles(version: number): Uint8Array {
  const n = 17 + 4 * version;
  const role = new Uint8Array(n * n); // Role.Data = 0
  const set = (r: number, c: number, v: Role) => {
    if (r >= 0 && c >= 0 && r < n && c < n) role[r * n + c] = v;
  };

  // separators (8x8 corner areas) first, then finders on top
  for (const [r0, c0] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
    for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) set(r0 + r, c0 + c, Role.Separator);
    for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) set(r0 + r, c0 + c, Role.Finder);
  }
  for (let i = 8; i < n - 8; i++) {
    set(6, i, Role.Timing);
    set(i, 6, Role.Timing);
  }
  for (const [ar, ac] of alignmentCentres(version))
    for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) set(ar + r, ac + c, Role.Alignment);

  // format information
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      set(8, i, Role.Format);
      set(i, 8, Role.Format);
    }
  }
  for (let i = 0; i < 8; i++) set(8, n - 1 - i, Role.Format);
  for (let i = 0; i < 7; i++) set(n - 1 - i, 8, Role.Format);
  set(n - 8, 8, Role.DarkModule);

  if (version >= 7) {
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 3; j++) {
        set(i, n - 11 + j, Role.Version);
        set(n - 11 + j, i, Role.Version);
      }
  }
  return role;
}
