# Photo QR Studio

**Turn a picture into a QR code that still scans, with no AI.**
Everything runs in your browser, so your photos are never uploaded. Every preview is decoded by an independent decoder before you download it.

**Live site: https://photo-qr-studio.vercel.app**

<p align="center">
  <img src="public/samples/art/art-seedling.png" width="260" alt="Seedling at sunrise art QR code">
  <img src="public/samples/art/art-sailboat.png" width="260" alt="Afternoon sail art QR code">
  <img src="public/samples/art/art-balloon.png" width="260" alt="Hot-air balloon art QR code">
</p>

## Samples

Seven original illustrations, each turned into a working QR code for `https://claude.ai`.
The art stays whole and in full colour. The code is drawn on top as small dots: a deeper shade of the art for dark modules and a lighter shade for light ones, with coloured rounded eyes.
Every sample was decoded with zxing at full size and in a small-print, soft-focus stress test before it was published.

| | | |
|:-:|:-:|:-:|
| <img src="public/samples/art/art-seedling.png" width="240"><br>**Seedling at sunrise** | <img src="public/samples/art/art-mountains.png" width="240"><br>**Valley river** | <img src="public/samples/art/art-books.png" width="240"><br>**Reading nook** |
| <img src="public/samples/art/art-constellation.png" width="240"><br>**Constellation of ideas** | <img src="public/samples/art/art-sailboat.png" width="240"><br>**Afternoon sail** | <img src="public/samples/art/art-balloon.png" width="240"><br>**Hot-air balloon** |
| <img src="public/samples/art/art-blooms.png" width="240"><br>**Garden blooms** | | |

Point your phone camera at any of them to try it.

## The app

![Photo QR Studio editor](docs/ui.jpg)

1. **Content:** type a URL or any text. The app shows the byte count and QR version as you type.
2. **Photo:** drop in your own image, or pick one of the sample illustrations under *Or try*.
3. **Style:** choose Halftone, Blend, Logo or Plain, then adjust brightness, colours, module shapes and eye shapes.
4. **Check and export:** the scan check runs on every change. Download a PNG (1024, 2048 or 4096 px) or an SVG.

## How the photo is built into the code (not an overlay)

| Mode | What happens |
|---|---|
| Halftone | Each module becomes 3×3 sub-cells. The centre sub-cell always carries the real data bit. Timing, alignment, format and version modules stay solid. The other 8 cells follow the photo (threshold or Floyd–Steinberg dithering, optionally in the photo's colours). Brightness defaults to −0.5 so the picture reads clearly. |
| Blend | Each dark data module takes the average photo colour beneath it, darkened to luminance ≤ 0.55 so it stays dark. |
| Logo | The photo goes in the centre. Data modules under it are knocked out, and the guard estimates the damage against the error-correction budget. |
| Plain | A styled code with no photo. |

The art-dot style of the samples above is produced by `scripts/make-art-samples.ts`. It isn't a mode in the editor yet.

### Scan check
Each preview is decoded by zxing-cpp (via `zxing-wasm`) in a web worker and compared with the exact payload, twice:
- **Full size:** the rendered code as is.
- **Small print + soft focus:** downscaled and blurred, to approximate a small print or a phone at a distance.

None of the inspected reference projects does QArt-style data-bit or Reed–Solomon manipulation, so this project doesn't claim it.

## Run it locally

```
npm install
npm run dev     # http://localhost:5173
npm test        # engine unit tests and render-then-decode round trips
npm run build   # static site in dist/ (deploy to any static host)
```

### Regenerate the samples

```
npx tsx scripts/make-art-samples.ts            # writes approved scenes to public/samples/art/
npx tsx scripts/make-art-samples.ts out balloon  # preview one scene into ./out
```

The script draws each scene as SVG, adds the code, renders it to PNG with `sharp`, and decodes the result. It keeps only codes that scan at full size. It also writes each plain illustration (`src-*.png`), which is what the editor loads when you pick a sample.

## Project layout

- `src/engine/`: encoder wrapper, role map, photo sampling, the halftone, blend and logo modes, the scan guard, shared path layers, and the SVG and canvas renderers.
- `src/validate/`: the decode worker, with the full-size pass and the small-print stress pass.
- `src/App.tsx`, `src/ui/`: the interface.
- `scripts/make-art-samples.ts`: the sample illustrations and the art-dot renderer.
- `tests/`: engine tests and round-trip decode tests.

## Credits and engine choice

The image modes are a TypeScript port of [artistic_qr](https://github.com/deaa-jahjah/artistic_qr) (MIT), with attribution in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
Encoding uses `qrcode-generator` (MIT) and decoding uses `zxing-wasm` (MIT).
The sample illustrations are original artwork made for this project.

<details>
<summary>Why this engine (repository evaluation, Dec 2026)</summary>

| | qrforge | artistic_qr | qart.js | qrtist |
|---|---|---|---|---|
| Stack | Python | Dart/Flutter | JS (canvas) | Vanilla JS |
| License | "MIT (Modified)": no explicit right to sell; derivatives must be renamed | **MIT** | GPL-3.0 | none |
| Photo in modules | No: background, dark-module texture or logo overlay | **Yes**: halftone and blend | Overlay (centre pixel kept, no bit control) | No: logo only |
| Validates output | Matrix only | Tests only (zxing2) | No | No |

Deliberate deviations from artistic_qr:
1. Error correction defaults to **H** for photo styles, and lowering it shows a warning.
2. Dithering lets the forced centre and function sub-cells diffuse their error, so the photo's tones stay balanced around them.
3. Light-on-dark colour schemes are flagged as an error, not silently inverted.
</details>
