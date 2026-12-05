/// <reference lib="webworker" />
// Independent validation: decodes the *rendered pixels* with zxing-cpp (zxing-wasm),
// a decoder unrelated to the encoder that produced the code.
import { prepareZXingModule, readBarcodes, type ReaderOptions } from 'zxing-wasm/reader';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';
import { stress } from './stress';

// serve the .wasm from our own build, never a CDN
prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) } });

const opts: ReaderOptions = { formats: ['QRCode'], tryHarder: true, tryInvert: false, maxNumberOfSymbols: 1 };

async function read(img: ImageData): Promise<string | null> {
  const res = await readBarcodes(img, opts);
  return res.find((r) => r.isValid)?.text ?? null;
}

export interface DecodeRequest {
  id: number;
  image: ImageData;
  /** integer downscale factor for the stress pass */
  stressFactor: number;
}
export interface DecodeResponse {
  id: number;
  full: string | null;
  small: string | null;
  error?: string;
}

self.onmessage = async (e: MessageEvent<DecodeRequest>) => {
  const { id, image, stressFactor } = e.data;
  try {
    const full = await read(image);
    const s = stress(image, stressFactor);
    const small = await read(new ImageData(s.data as Uint8ClampedArray<ArrayBuffer>, s.width, s.height));
    self.postMessage({ id, full, small } satisfies DecodeResponse);
  } catch (err) {
    self.postMessage({ id, full: null, small: null, error: String(err) } satisfies DecodeResponse);
  }
};
