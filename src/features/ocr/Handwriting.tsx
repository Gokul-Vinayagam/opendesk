import { useRef, useState, useEffect, type PointerEvent } from 'react';
import type { Box, OcrProject, OcrPage } from './types';
import { getAsset } from './assets';
import { sample, recognize } from './pattern';
type Props = {
  project: OcrProject;
  page: OcrPage;
  disabled: boolean;
  update: (fn: (p: OcrProject) => OcrProject) => void;
};
export default function Handwriting(props: Props) {
  const [open, toggle] = useState(false);
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>Handwriting review · experimental</summary>
      {open && <Patterns {...props} />}
    </details>
  );
}
function Patterns({ project, page, disabled, update }: Props) {
  const [image, show] = useState<ImageBitmap>(),
    [issue, warn] = useState(''),
    [label, set] = useState('');
  const [box, select] = useState<Box>(),
    [index, target] = useState(-1),
    [pixels, read] = useState<number[]>();
  const canvas = useRef<HTMLCanvasElement>(null),
    start = useRef<{ x: number; y: number }>();
  const samples = project.handwriting ?? [];
  useEffect(() => {
    let disposed = false,
      bitmap: ImageBitmap | undefined;
    void getAsset(page.image!)
      .then((blob) => createImageBitmap(blob))
      .then((b) => {
        if (disposed) b.close();
        else {
          bitmap = b;
          show(b);
        }
      })
      .catch(() => warn('Could not open the processed scan.'));
    return () => {
      disposed = true;
      bitmap?.close();
    };
  }, [page.image]);
  useEffect(() => {
    const el = canvas.current;
    if (!image || !el) return;
    const ratio = Math.min(1, 850 / image.width, 1200 / image.height);
    el.width = Math.max(1, image.width * ratio);
    el.height = Math.max(1, image.height * ratio);
    const ctx = el.getContext('2d')!;
    ctx.drawImage(image, 0, 0, el.width, el.height);
    if (box) {
      ctx.strokeStyle = '#0077ff';
      ctx.lineWidth = 3;
      ctx.strokeRect(
        box.x0 * ratio,
        box.y0 * ratio,
        (box.x1 - box.x0) * ratio,
        (box.y1 - box.y0) * ratio,
      );
    }
  }, [image, box]);
  function inspect(area: Box, i = -1) {
    if (!image) return;
    select(area);
    target(i);
    set(page.lines?.[i]?.text ?? '');
    read(undefined);
    warn('');
    try {
      read(sample(image, area));
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Choose a different sample.');
    }
  }
  function point(e: PointerEvent<HTMLCanvasElement>) {
    const bounds = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.round(image!.width * Math.max(0, Math.min(1, (e.clientX - bounds.x) / bounds.width))),
      y: Math.round(
        image!.height * Math.max(0, Math.min(1, (e.clientY - bounds.y) / bounds.height)),
      ),
    };
  }
  function area(e: PointerEvent<HTMLCanvasElement>) {
    const a = start.current!,
      b = point(e);
    return {
      x0: Math.min(a.x, b.x),
      x1: Math.max(a.x, b.x),
      y0: Math.min(a.y, b.y),
      y1: Math.max(a.y, b.y),
    };
  }
  function apply() {
    if (!box || !label.trim()) return;
    const text = label.trim();
    update((p) => ({
      ...p,
      pages: p.pages.map((v) => {
        if (v.id !== page.id) return v;
        const lines = [...(v.lines ?? [])];
        if (index < 0)
          lines.push({
            box,
            text,
            original: '',
            confidence: 0,
            words: [],
            block: 0,
            paragraph: lines.length,
          });
        else if (lines[index]) lines[index] = { ...lines[index], text };
        return { ...v, lines, error: undefined };
      }),
    }));
    select(undefined);
    read(undefined);
    set('');
    target(-1);
  }
  const suggestions = pixels ? recognize(pixels, samples) : [];
  return (
    <fieldset disabled={disabled || !image} style={{ minWidth: 0 }}>
      <p>
        Drag around one repeated digit or short label to append a line, or choose an existing line
        to correct it. Teach a few examples with similar spacing. Scores measure shape similarity.
        Check each suggestion.
      </p>
      <select
        aria-label="Handwriting line"
        style={{ maxWidth: '100%' }}
        value={index}
        onChange={(e) => {
          const i = +e.target.value;
          if (i >= 0) inspect(page.lines![i].box, i);
          else {
            target(-1);
            select(undefined);
            read(undefined);
            set('');
          }
        }}
      >
        <option value={-1}>Draw a new box</option>
        {page.lines?.map((l, i) => (
          <option key={i} value={i}>
            {i + 1} · {l.text.slice(0, 40)}
          </option>
        ))}
      </select>
      {image && (
        <canvas
          ref={canvas}
          style={{
            maxWidth: '100%',
            maxHeight: 540,
            touchAction: 'none',
            cursor: 'crosshair',
            display: 'block',
          }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            start.current = point(e);
            read(undefined);
            select(undefined);
          }}
          onPointerMove={(e) => {
            if (start.current) select(area(e));
          }}
          onPointerCancel={() => {
            start.current = undefined;
            select(undefined);
          }}
          onPointerUp={(e) => {
            if (!start.current) return;
            const b = area(e);
            start.current = undefined;
            if (b.x1 - b.x0 > 2 && b.y1 - b.y0 > 2) inspect(b);
            else select(undefined);
          }}
        />
      )}
      {issue && <p role="alert">{issue}</p>}
      {box && (
        <>
          {suggestions.map(([text, score]) => (
            <button key={text} onClick={() => set(text)}>
              {text} · {Math.round(score * 100)}%
            </button>
          ))}
          <label>
            Transcription
            <input value={label} maxLength={160} onChange={(e) => set(e.target.value)} />
          </label>
          <button
            disabled={!label.trim() || !pixels || samples.length >= 100}
            onClick={() =>
              update((p) => ({
                ...p,
                handwriting: [...(p.handwriting ?? []), { label: label.trim(), pixels: pixels! }],
              }))
            }
          >
            Teach sample
          </button>
          <button disabled={!label.trim()} onClick={apply}>
            {index < 0 ? 'Append line' : 'Correct line'}
          </button>
        </>
      )}
      <p>{samples.length} of 100 examples saved in this project.</p>
      {samples.length > 0 && (
        <button onClick={() => update((p) => ({ ...p, handwriting: p.handwriting?.slice(0, -1) }))}>
          Forget last example
        </button>
      )}
    </fieldset>
  );
}
