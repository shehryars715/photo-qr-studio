import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { drawScene } from './engine/canvas';
import { encode } from './engine/encode';
import { checkDesign, type Warning } from './engine/guard';
import { sceneLayers, type Layer } from './engine/layers';
import { buildScene, type Design, type EyeShape, type Fill, type Mode, type ModuleShape, type Scene } from './engine/scene';
import { sceneToSvg } from './engine/svg';
import type { EcLevel, QrMatrix } from './engine/types';
import { download, loadPhoto, type LoadedPhoto } from './ui/photo';
import { decodeImage } from './validate/client';

const DEFAULT: Design = {
  text: 'https://example.com',
  ec: 'H',
  mode: 'halftone',
  style: { fg: { kind: 'solid', color: '#14110f' }, bg: '#ffffff', moduleShape: 'square', eyeShape: 'circle' },
  halftone: { brightness: 0, dithering: true, colored: true },
  blend: { opacity: 1, enforceContrast: true },
  logo: { scale: 0.24, padding: 0.5, shape: 'circle' },
};

const SAMPLE_PHOTOS = ['jellyfish', 'photographer', 'bear', 'lioness', 'puppy', 'pug'];
type SampleCode = { file: string; photo: string; style: string; author: string; source: string };

const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: 'halftone', label: 'Halftone', hint: 'The photo is redrawn as sub-module dots. The centre of every module keeps the data.' },
  { id: 'blend', label: 'Blend', hint: 'Each dark module is tinted with the photo colour beneath it.' },
  { id: 'logo', label: 'Logo', hint: 'The photo sits in the centre. Data modules underneath are cleared.' },
  { id: 'plain', label: 'Plain', hint: 'A styled code without a photo.' },
];

const PREVIEW_PX = 960;
/** validation renders at 9 px per module (3 px per halftone sub-cell) */
const VALIDATE_MODULE_PX = 9;
const STRESS_FACTOR = 2;

type Built = { m: QrMatrix; scene: Scene; layers: Layer[]; warnings: Warning[] } | { error: string };
type Check = { state: 'idle' | 'checking' } | { state: 'done'; full: string | null; small: string | null; expected: string; error?: string };

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function App() {
  const [design, setDesign] = useState<Design>(DEFAULT);
  const [photo, setPhoto] = useState<LoadedPhoto | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [exportPx, setExportPx] = useState(2048);
  const [check, setCheck] = useState<Check>({ state: 'idle' });
  const [dragging, setDragging] = useState(false);
  const [gallery, setGallery] = useState<SampleCode[]>([]);

  // start with a sample photo so the first preview already shows the effect
  useEffect(() => {
    pickSample(SAMPLE_PHOTOS[0]);
    fetch('/samples/manifest.json')
      .then((r) => r.json())
      .then(setGallery)
      .catch(() => {});
  }, []);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const checkId = useRef(0);
  const d = useDebounced(design, 120);

  const built: Built = useMemo(() => {
    if (!d.text) return { error: 'Enter some content to encode.' };
    try {
      const m = encode(d.text, d.ec);
      const scene = buildScene(m, d, photo?.pixels ?? null);
      return { m, scene, layers: sceneLayers(scene), warnings: checkDesign(m, d, scene, !!photo) };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  }, [d, photo]);

  // live preview
  useEffect(() => {
    const ctx = previewRef.current?.getContext('2d');
    if (!ctx) return;
    if ('error' in built) {
      ctx.clearRect(0, 0, PREVIEW_PX, PREVIEW_PX);
      return;
    }
    drawScene(ctx, built.scene, PREVIEW_PX, photo?.canvas, built.layers);
  }, [built, photo]);

  // independent decode of the rendered pixels
  useEffect(() => {
    if ('error' in built) {
      setCheck({ state: 'idle' });
      return;
    }
    const id = ++checkId.current;
    setCheck({ state: 'checking' });
    const px = (built.scene.size + 2 * built.scene.quiet) * VALIDATE_MODULE_PX;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = px;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    drawScene(ctx, built.scene, px, photo?.canvas, built.layers);
    const expected = d.text;
    decodeImage(ctx.getImageData(0, 0, px, px), STRESS_FACTOR).then((r) => {
      if (id === checkId.current) setCheck({ state: 'done', full: r.full, small: r.small, expected, error: r.error });
    });
  }, [built, photo, d.text]);

  const set = <K extends keyof Design>(k: K, v: Design[K]) => setDesign((s) => ({ ...s, [k]: v }));
  const setStyle = (p: Partial<Design['style']>) => setDesign((s) => ({ ...s, style: { ...s.style, ...p } }));

  async function pickSample(name: string) {
    try {
      const blob = await (await fetch(`/samples/photos/${name}.jpg`)).blob();
      setPhoto(await loadPhoto(new File([blob], `${name}.jpg`, { type: 'image/jpeg' })));
    } catch {
      /* offline: the user can still upload */
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    setPhotoError(null);
    try {
      setPhoto(await loadPhoto(file));
    } catch (e) {
      setPhotoError(e instanceof Error ? e.message : String(e));
    }
  }

  function savePng() {
    if ('error' in built) return;
    const c = document.createElement('canvas');
    c.width = c.height = exportPx;
    drawScene(c.getContext('2d')!, built.scene, exportPx, photo?.canvas, built.layers);
    c.toBlob((b) => b && download(b, `qr-${exportPx}.png`), 'image/png');
  }

  function saveSvg() {
    if ('error' in built) return;
    const svg = sceneToSvg(built.scene, 1024, built.scene.logo ? photo?.dataUrl : undefined);
    download(new Blob([svg], { type: 'image/svg+xml' }), 'qr.svg');
  }

  const fg = design.style.fg;
  const fillKind = fg.kind;
  const fgFrom = fg.kind === 'solid' ? fg.color : fg.from;
  const fgTo = fg.kind === 'solid' ? '#3b2a20' : fg.to;
  const setFill = (f: Fill) => setStyle({ fg: f });
  const ok = check.state === 'done' && check.full === check.expected;
  const smallOk = check.state === 'done' && check.small === check.expected;
  const needsPhoto = design.mode !== 'plain';

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <span className="mark" aria-hidden />
          Photo QR Studio
        </div>
        <p className="tag">Artistic QR codes from your photos. Everything stays in your browser.</p>
      </header>

      <main className="layout">
        <section className="controls">
          <Panel n="1" title="Content">
            <textarea
              value={design.text}
              onChange={(e) => set('text', e.target.value)}
              rows={3}
              spellCheck={false}
              placeholder="https://your-link.com or any text"
            />
            <div className="meta">
              {new TextEncoder().encode(design.text).length} bytes
              {'m' in built && ` · version ${built.m.version} · ${built.m.size}×${built.m.size} modules`}
            </div>
            <p className="hint">Shorter content gives bigger modules, and bigger modules let more of the photo show.</p>
          </Panel>

          <Panel n="2" title="Photo">
            <label
              className={`drop ${dragging ? 'over' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                onFile(e.dataTransfer.files[0]);
              }}
            >
              <input type="file" accept="image/*" onChange={(e) => onFile(e.target.files?.[0])} hidden />
              {photo ? (
                <span className="thumbrow">
                  <img src={photo.dataUrl} alt="" className="thumb" />
                  <span>
                    <strong>{photo.name}</strong>
                    <br />
                    <small>Click or drop to replace</small>
                  </span>
                </span>
              ) : (
                <span>
                  <strong>Drop a photo</strong> or click to browse
                  <br />
                  <small>JPEG, PNG or WebP. High-contrast subjects work best.</small>
                </span>
              )}
            </label>
            <div className="samples">
              <span>Or try</span>
              {SAMPLE_PHOTOS.map((n) => (
                <button key={n} className={photo?.name === `${n}.jpg` ? 'on' : ''} onClick={() => pickSample(n)} title={n}>
                  <img src={`/samples/photos/${n}.jpg`} alt={n} loading="lazy" />
                </button>
              ))}
            </div>
            {photo && (
              <button className="link" onClick={() => setPhoto(null)}>
                Remove photo
              </button>
            )}
            {photoError && <p className="err">{photoError}</p>}
          </Panel>

          <Panel n="3" title="Style">
            <Segmented value={design.mode} options={MODES.map((m) => [m.id, m.label])} onChange={(v) => set('mode', v as Mode)} />
            <p className="hint">{MODES.find((m) => m.id === design.mode)?.hint}</p>

            {design.mode === 'halftone' && (
              <Slider label="Brightness" min={-1} max={1} step={0.05} value={design.halftone.brightness} onChange={(v) => set('halftone', { ...design.halftone, brightness: v })} />
            )}
            {design.mode === 'blend' && (
              <Slider label="Photo strength" min={0} max={1} step={0.05} value={design.blend.opacity} onChange={(v) => set('blend', { ...design.blend, opacity: v })} />
            )}
            {design.mode === 'logo' && (
              <Slider label="Size" min={0.1} max={0.3} step={0.01} value={design.logo.scale} onChange={(v) => set('logo', { ...design.logo, scale: v })} />
            )}

            <details className="more">
              <summary>More options</summary>
              {design.mode === 'halftone' && (
                <>
                  <Toggle label="Dithering" checked={design.halftone.dithering} onChange={(v) => set('halftone', { ...design.halftone, dithering: v })} />
                  <Toggle label="Photo colours" checked={design.halftone.colored} onChange={(v) => set('halftone', { ...design.halftone, colored: v })} />
                </>
              )}
              {design.mode === 'blend' && (
                <Toggle label="Keep contrast" checked={design.blend.enforceContrast} onChange={(v) => set('blend', { ...design.blend, enforceContrast: v })} />
              )}
              {design.mode === 'logo' && (
                <>
                  <Slider label="Padding" min={0} max={2} step={0.25} value={design.logo.padding} onChange={(v) => set('logo', { ...design.logo, padding: v })} />
                  <Field label="Photo shape">
                    <Segmented value={design.logo.shape} options={[['square', 'Square'], ['rounded', 'Rounded'], ['circle', 'Circle']]} onChange={(v) => set('logo', { ...design.logo, shape: v as EyeShape })} />
                  </Field>
                </>
              )}
              {design.mode !== 'halftone' && (
                <Field label="Modules">
                  <Segmented
                    value={design.style.moduleShape}
                    options={[['square', 'Square'], ['rounded', 'Rounded'], ['circle', 'Dots'], ['diamond', 'Diamond']]}
                    onChange={(v) => setStyle({ moduleShape: v as ModuleShape })}
                  />
                </Field>
              )}
              <Field label="Corners">
                <Segmented value={design.style.eyeShape} options={[['circle', 'Circle'], ['rounded', 'Rounded'], ['square', 'Square']]} onChange={(v) => setStyle({ eyeShape: v as EyeShape })} />
              </Field>
              <Field label="Ink">
                <Segmented
                  value={fillKind}
                  options={[['solid', 'Solid'], ['linear', 'Linear'], ['radial', 'Radial']]}
                  onChange={(v) =>
                    setFill(v === 'solid' ? { kind: 'solid', color: fgFrom } : v === 'linear' ? { kind: 'linear', from: fgFrom, to: fgTo, angle: 45 } : { kind: 'radial', from: fgFrom, to: fgTo })
                  }
                />
              </Field>
              <div className="colors">
                <Color label={fillKind === 'solid' ? 'Ink' : 'From'} value={fgFrom} onChange={(c) => setFill(fg.kind === 'solid' ? { kind: 'solid', color: c } : { ...fg, from: c })} />
                {fg.kind !== 'solid' && <Color label="To" value={fg.to} onChange={(c) => setFill({ ...fg, to: c })} />}
                <Color label="Paper" value={design.style.bg} onChange={(c) => setStyle({ bg: c })} />
              </div>
              {fg.kind === 'linear' && <Slider label="Angle" min={0} max={360} step={5} value={fg.angle} onChange={(v) => setFill({ ...fg, angle: v })} />}
              <Field label="Error correction">
                <Segmented value={design.ec} options={[['L', 'L 7%'], ['M', 'M 15%'], ['Q', 'Q 25%'], ['H', 'H 30%']]} onChange={(v) => set('ec', v as EcLevel)} />
              </Field>
              <p className="hint">H (the default) survives the most photo detail. Lower levels give smaller codes but scan less reliably.</p>
            </details>
          </Panel>
        </section>

        <aside className="stage">
          <div className="frame">
            <canvas ref={previewRef} width={PREVIEW_PX} height={PREVIEW_PX} className="preview" aria-label="QR code preview" />
            {'error' in built && <div className="overlay">{built.error}</div>}
            {needsPhoto && !photo && !('error' in built) && <div className="ribbon">Add a photo to see the effect</div>}
          </div>

          <div className={`status ${check.state === 'done' ? (ok ? (smallOk ? 'good' : 'fair') : 'bad') : ''}`}>
            {check.state === 'checking' && <span>Checking that it scans…</span>}
            {check.state === 'idle' && <span>Nothing to check yet.</span>}
            {check.state === 'done' && (
              <>
                <strong>{ok ? (smallOk ? 'Scans correctly' : 'Scans when printed large') : 'Does not scan'}</strong>
                <ul className="checks">
                  <li className={ok ? 'pass' : 'fail'}>Full size</li>
                  <li className={smallOk ? 'pass' : 'fail'}>Small print + soft focus</li>
                </ul>
                <small>
                  {check.full === null
                    ? 'The independent decoder (zxing) found no readable code.'
                    : ok
                      ? `zxing decoded: “${truncate(check.full)}”`
                      : `zxing read different content: “${truncate(check.full)}”`}
                  {check.error ? ` (${check.error})` : ''}
                </small>
                {!ok && <small>Try: error correction H, higher brightness, lower photo strength, or shorter content.</small>}
              </>
            )}
          </div>

          {'warnings' in built && built.warnings.length > 0 && (
            <ul className="warnings">
              {built.warnings.map((w, i) => (
                <li key={i} className={w.level}>
                  {w.message}
                </li>
              ))}
            </ul>
          )}

          <div className="downloads">
            <select value={exportPx} onChange={(e) => setExportPx(+e.target.value)} aria-label="PNG size">
              <option value={1024}>1024 px</option>
              <option value={2048}>2048 px</option>
              <option value={4096}>4096 px</option>
            </select>
            <button className="primary" onClick={savePng} disabled={'error' in built}>
              Download PNG
            </button>
            <button onClick={saveSvg} disabled={'error' in built}>
              SVG
            </button>
          </div>
          {check.state === 'done' && !ok && <p className="err small">This design did not decode. Test it with your phone before you print it.</p>}
        </aside>
      </main>

      {gallery.length > 0 && (
        <section className="gallery">
          <h2>Sample codes</h2>
          <p className="hint">Every sample links to claude.ai and decoded correctly with zxing before it was published.</p>
          <div className="grid">
            {gallery.map((g) => (
              <figure key={g.file}>
                <img src={`/samples/${g.file}`} alt={`QR code to claude.ai made from the ${g.photo} photo, ${g.style} style`} loading="lazy" />
                <figcaption>
                  {g.photo} · {g.style}
                  <br />
                  <a href={g.source} target="_blank" rel="noreferrer">
                    Photo: {g.author} / Unsplash
                  </a>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      <footer className="foot">
        Not AI. The photo is mapped onto the QR modules with deterministic image processing. Every preview is checked by an independent decoder.
      </footer>
    </div>
  );
}

const truncate = (s: string) => (s.length > 60 ? s.slice(0, 57) + '…' : s);

function Panel({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  return (
    <div className="panel">
      <h2>
        <span className="num">{n}</span>
        {title}
      </h2>
      {children}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="field">
      <span className="label">{label}</span>
      {children}
    </div>
  );
}

function Segmented({ value, options, onChange, disabled }: { value: string; options: [string, string][]; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <div className={`seg ${disabled ? 'disabled' : ''}`} role="radiogroup">
      {options.map(([id, label]) => (
        <button key={id} role="radio" aria-checked={value === id} className={value === id ? 'on' : ''} onClick={() => onChange(id)} disabled={disabled}>
          {label}
        </button>
      ))}
    </div>
  );
}

function Slider({ label, value, onChange, ...r }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <label className="field slider">
      <span className="label">
        {label} <output>{Number.isInteger(r.step) ? value : value.toFixed(2)}</output>
      </span>
      <input type="range" value={value} {...r} onChange={(e) => onChange(+e.target.value)} />
    </label>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="track" aria-hidden />
      {label}
    </label>
  );
}

function Color({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="color">
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
      <span>
        {label}
        <code>{value}</code>
      </span>
    </label>
  );
}
