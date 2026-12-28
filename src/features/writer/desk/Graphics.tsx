import { useMemo, useEffect, useRef, useState } from 'react';
import { selected } from './context';
import { usePicture } from './picture';
import { useTools } from './context';
const symbols = [
  '★',
  '→',
  '✓',
  '♥',
  '♦',
  '▲',
  '●',
  '☀',
  '☎',
  '⚑',
  '✉',
  '⌂',
  '✎',
  '✔',
  '⚙',
  '✦',
  '∞',
  '♬',
  '♟',
  '⚠',
];
export function Artwork() {
  const { panel, e } = useTools();
  const insert = usePicture();
  return <Art panel={panel} insert={insert} initial={selected(e)} />;
}
export function Art({
  panel,
  insert,
  initial,
}: {
  panel: string;
  insert: (src: string, alt?: string) => void;
  initial: string;
}) {
  const [color, pick] = useState('#2563b9');
  const graph = panel === 'Chart',
    flow = panel === 'Diagram',
    icon = panel === 'Icons';
  const [text, set] = useState(
    initial ||
      (graph
        ? 'Research,12\nDesign,18\nTesting,9'
        : flow
          ? 'Plan\nDesign\nDeliver'
          : icon
            ? '★'
            : 'OpenDesk'),
  );
  const [style, choose] = useState('Bars');
  const canvas = useRef<HTMLCanvasElement>(null);
  const rows = useMemo(
    () =>
      text
        .trim()
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    [text],
  );
  const invalid =
    rows.length > 10 ||
    !rows.length ||
    (graph &&
      rows.some(
        (s) => !/^.+,\s*\d+(\.\d+)?$/.test(s) || !Number.isFinite(Number(s.split(',').at(-1))),
      ));
  useEffect(() => {
    const c = canvas.current!;
    c.width = icon ? 200 : 960;
    c.height = flow || graph ? Math.max(160, rows.length * 78 + 30) : 200;
    const ctx = c.getContext('2d')!;
    if (invalid) return;
    ctx.fillStyle = color;
    ctx.textBaseline = 'middle';
    if (graph) {
      const values = rows.map((r) => Number(r.split(',').at(-1))),
        max = Math.max(1, ...values);
      rows.forEach((r, i) => {
        const x = 248 + (values[i] / max) * 570,
          y = 50 + i * 78;
        ctx.font = 'bold 29px sans-serif';
        ctx.fillText(r.slice(0, r.lastIndexOf(',')), 10, y, 220);
        ctx.fillText(String(values[i]), x + 18, y, 120);
        if (style === 'Bars') ctx.fillRect(248, y - 23, x - 248, 46);
        else {
          ctx.beginPath();
          ctx.arc(x, y, 12, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    } else if (flow) {
      rows.forEach((r, i) => {
        const y = 16 + i * 78;
        ctx.fillStyle = color;
        ctx.fillRect(110, y, 740, 54);
        if (i < rows.length - 1) {
          ctx.beginPath();
          ctx.moveTo(460, y + 54);
          ctx.lineTo(480, y + 74);
          ctx.lineTo(500, y + 54);
          ctx.fill();
        }
        ctx.fillStyle = 'white';
        ctx.textAlign = 'center';
        ctx.font = 'bold 29px sans-serif';
        ctx.fillText(r, 480, y + 28, 712);
      });
    } else {
      ctx.textAlign = 'center';
      ctx.font = icon ? '148px sans-serif' : 'italic bold 132px Georgia';
      if (!icon) {
        ctx.shadowColor = '#283c6066';
        ctx.shadowOffsetY = 8;
        ctx.shadowBlur = 6;
      }
      ctx.fillText(text, c.width / 2, 100, c.width - 18);
    }
  }, [text, style, color, icon, flow, graph, invalid, rows]);
  return (
    <>
      {icon ? (
        <div className="wd-row">
          {symbols.map((s) => (
            <button key={s} aria-pressed={s === text} onClick={() => set(s)}>
              {s}
            </button>
          ))}
        </div>
      ) : (
        <label>
          {graph ? 'Category,number · one per line' : flow ? 'One step per line' : 'Display text'}
          <textarea value={text} onChange={(v) => set(v.target.value)} />
        </label>
      )}
      <div className="wd-row">
        <label>
          Color
          <input type="color" value={color} onChange={(v) => pick(v.target.value)} />
        </label>
        {graph && (
          <label>
            Chart style
            <select value={style} onChange={(v) => choose(v.target.value)}>
              <option>Bars</option>
              <option>Dots</option>
            </select>
          </label>
        )}
      </div>
      <canvas ref={canvas} aria-label="Artwork preview" />
      {invalid && (
        <p>
          Enter up to ten rows. Charts require labels and positive numbers separated by a comma.
        </p>
      )}
      <button disabled={invalid} onClick={() => insert(canvas.current!.toDataURL(), text)}>
        Insert as image
      </button>
    </>
  );
}
