# Photo QR Studio (working name)

Turn an ordinary photo into an artistic QR code without AI. Everything runs in the browser, so photos are never uploaded.
Each preview is decoded by an independent decoder (zxing-cpp via `zxing-wasm`) and checked against the exact payload.

```
npm install
npm run dev     # http://localhost:5173
npm test        # engine unit tests and render-then-decode round trips
npm run build   # static site in dist/ (deploy to any static host)
```

## How the photo is integrated (not an overlay)
| Mode | What happens |
|---|---|
| Halftone | Each module becomes 3×3 sub-cells. The centre sub-cell always carries the real data bit. Timing, alignment, format and version modules stay solid. The other 8 cells follow the photo (threshold or Floyd–Steinberg dithering, optionally in the photo's colours). |
| Blend | Each dark data module takes the average photo colour beneath it, darkened to luminance ≤ 0.55 so it stays dark. |
| Logo | The photo goes in the centre. Data modules under it are knocked out, and the guard estimates the damage against the error-correction budget. |

None of the inspected repositories does QArt-style data-bit or Reed–Solomon manipulation, so this product does not claim it.

## Repository evaluation (Dec 2026)
| | qrforge | artistic_qr | qart.js | qrtist |
|---|---|---|---|---|
| Stack | Python | Dart/Flutter | JS (canvas) | Vanilla JS |
| License | "MIT (Modified)": no explicit right to sell; derivatives must be renamed | **MIT** | GPL-3.0 | none |
| Photo in modules | No: background, dark-module texture or logo overlay | **Yes**: halftone and blend | Overlay (centre pixel kept, no bit control) | No: logo only |
| Validates output | Matrix only | Tests only (zxing2) | No | No |

**Engine choice:** artistic_qr's image modes, ported to TypeScript with attribution (see THIRD_PARTY_NOTICES.md).
Encoding uses `qrcode-generator` (MIT) and decoding uses `zxing-wasm` (MIT). Both are maintained libraries, so neither is reimplemented here.

### Deliberate deviations from artistic_qr
1. Error correction defaults to **H** for photo styles, and lowering it shows a warning. artistic_qr only warns, and only in debug builds.
2. Dithering lets the forced centre and function sub-cells diffuse their error, so the photo's tones stay balanced around them.
3. Light-on-dark colour schemes are flagged as an error, not silently inverted.

## Layout
- `src/engine/`: encoder wrapper, role map, photo sampling, the halftone, blend and logo modes, the scan guard, shared path layers, and the SVG and canvas renderers.
- `src/validate/`: decode worker, with a full-size pass and a small-print soft-focus stress pass.
- `src/App.tsx`, `src/ui/`: the interface.
