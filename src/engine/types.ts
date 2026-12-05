export type EcLevel = 'L' | 'M' | 'Q' | 'H';

/** Role of each module in the symbol (after artistic_qr's QrModuleRole). */
export const Role = {
  Data: 0,
  Finder: 1,
  Separator: 2,
  Timing: 3,
  Alignment: 4,
  Format: 5,
  Version: 6,
  DarkModule: 7,
} as const;
export type Role = (typeof Role)[keyof typeof Role];

export interface QrMatrix {
  /** modules per side (without quiet zone) */
  size: number;
  version: number;
  ec: EcLevel;
  /** 1 = dark, row-major size*size */
  dark: Uint8Array;
  role: Uint8Array;
}

export type RGB = [number, number, number];

/** RGBA pixels, as in ImageData. */
export interface Pixels {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}
