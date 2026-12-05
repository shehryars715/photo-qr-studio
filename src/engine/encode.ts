import qrcode from 'qrcode-generator';
import { buildRoles } from './roles';
import type { EcLevel, QrMatrix } from './types';

// qrcode-generator's default byte conversion truncates to Latin-1; use UTF-8 instead.
qrcode.stringToBytes = (s: string) => Array.from(new TextEncoder().encode(s));

export class DataTooLongError extends Error {}

/** Encodes text (byte mode, UTF-8) at the smallest version >= minVersion that fits. */
export function encode(text: string, ec: EcLevel, minVersion = 1): QrMatrix {
  for (let v = Math.max(1, minVersion); v <= 40; v++) {
    const qr = qrcode(v as Parameters<typeof qrcode>[0], ec);
    qr.addData(text, 'Byte');
    try {
      qr.make();
    } catch (e) {
      if (String(e).includes('overflow')) continue;
      throw e;
    }
    const size = qr.getModuleCount();
    const dark = new Uint8Array(size * size);
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) dark[r * size + c] = qr.isDark(r, c) ? 1 : 0;
    return { size, version: v, ec, dark, role: buildRoles(v) };
  }
  throw new DataTooLongError(`Payload too long for a QR code at error-correction level ${ec}.`);
}
