import type { DecodeRequest, DecodeResponse } from './decode.worker';

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, (r: DecodeResponse) => void>();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('./decode.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<DecodeResponse>) => {
      pending.get(e.data.id)?.(e.data);
      pending.delete(e.data.id);
    };
  }
  return worker;
}

export function decodeImage(image: ImageData, stressFactor: number): Promise<DecodeResponse> {
  const id = ++seq;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    getWorker().postMessage({ id, image, stressFactor } satisfies DecodeRequest, [image.data.buffer]);
  });
}
