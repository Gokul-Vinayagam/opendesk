import { useRef, useState } from 'react';
import { OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { getDocument } from '../../../lib/pdfRenderer';
import type { Studio } from '../useStudio';
import { download, pageRows, renderPage } from './convert';
import { clamp } from '../studioTypes';
export function Visuals({ s }: { s: Studio }) {
  const [info, show] = useState('');
  const [result, preview] = useState('');
  const [region, set] = useState([10, 10, 60, 45]);
  const [num, choose] = useState(1);
  const page = s.reader.page;
  const compare = s.panel === 'Compare';
  const [other, load] = useState<File>();
  const regionMode = ['Snip and pin', 'Measure'].includes(s.panel);
  async function inspect(signal: AbortSignal) {
    preview('');
    show('');
    const p = await s.pdf!.getPage(page + 1);
    const [x, y, u, v] = region.map((n) => n / 100);
    if (s.panel === 'Measure') {
      const { width, height } = p.getViewport({ scale: 1 });
      const a = ((u - x) * width * 25.4) / 72,
        b = ((v - y) * height * 25.4) / 72;
      show(
        'On paper · ' +
          Math.hypot(a, b).toFixed(2) +
          ' mm diagonal · ' +
          Math.abs(a * b).toFixed(2) +
          ' mm² area',
      );
      return;
    }
    if (s.panel === 'Extract image') {
      const ops = await p.getOperatorList();
      const ids = [
        ...new Set(
          ops.fnArray.flatMap((f, i) =>
            f === OPS.paintImageXObject ? [String(ops.argsArray[i][0])] : [],
          ),
        ),
      ];
      if (!ids.length || !ids[num - 1])
        return show(
          'This page has ' +
            ids.length +
            ' supported image references. Use Snip and pin to capture rendered content.',
        );
      const id = ids[num - 1];
      const data = await new Promise<{
        bitmap?: ImageBitmap;
        data?: Uint8Array;
        width: number;
        height: number;
      }>((resolve, reject) => {
        const timer = setTimeout(() => reject(Error()), 8000);
        (id.startsWith('g_') ? p.commonObjs : p.objs).get(
          id,
          (value: Parameters<typeof resolve>[0]) => {
            clearTimeout(timer);
            resolve(value);
          },
        );
      });
      if (data.width * data.height > 10000000) throw Error('PDF: The image exceeds 10 megapixels.');
      const canvas = document.createElement('canvas');
      canvas.width = data.width;
      canvas.height = data.height;
      const ctx = canvas.getContext('2d')!;
      if (data.bitmap) ctx.drawImage(data.bitmap, 0, 0);
      else if (data.data) {
        const bytes = data.data,
          n = bytes.length / (data.width * data.height);
        if (n !== 3 && n !== 4) throw Error('PDF: This encoding needs Snip and pin.');
        const pixels = ctx.createImageData(data.width, data.height);
        for (let j = 0; j < bytes.length / n; j++) {
          for (let c = 0; c < 3; c++) pixels.data[4 * j + c] = bytes[n * j + c];
          pixels.data[4 * j + 3] = n === 4 ? bytes[n * j + 3] : 255;
        }
        ctx.putImageData(pixels, 0, 0);
      } else throw Error();
      preview(canvas.toDataURL());
      show('Image ' + num + ' of ' + ids.length);
      return;
    }
    const canvas = await renderPage(p, signal, compare ? 1 : 2);
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    if (!compare) {
      const out = document.createElement('canvas');
      out.width = Math.max(1, Math.abs(u - x) * canvas.width);
      out.height = Math.max(1, Math.abs(v - y) * canvas.height);
      out
        .getContext('2d')!
        .drawImage(canvas, -Math.min(x, u) * canvas.width, -Math.min(y, v) * canvas.height);
      preview(out.toDataURL());
      return;
    }
    if (!other || other.size > 60000000) throw Error('PDF: Choose a comparison file under 60 MB.');
    const task = getDocument({ data: await other.arrayBuffer() });
    const stop = () => void task.destroy();
    signal.addEventListener('abort', stop, { once: true });
    try {
      const doc = await task.promise;
      if (num > doc.numPages) throw Error('PDF: Choose an existing comparison page.');
      const b = await renderPage(await doc.getPage(num), signal, 1);
      const { width: w, height: h } = canvas;
      const old = ctx.getImageData(0, 0, w, h);
      ctx.drawImage(b, 0, 0, w, h);
      const next = ctx.getImageData(0, 0, w, h);
      let diff = 0;
      for (let i = 0; i < old.data.length; i += 4) {
        if ([0, 1, 2].some((j) => Math.abs(old.data[i + j] - next.data[i + j]) > 24)) {
          old.data.set([227, 32, 84, 255], i);
          diff++;
        }
      }
      ctx.putImageData(old, 0, 0);
      preview(canvas.toDataURL());
      const left = (await pageRows(s.pdf!, page)).map((r) => r.join(' ')),
        right = (await pageRows(doc, num - 1)).map((r) => r.join(' '));
      const lines = Array.from({ length: Math.max(left.length, right.length) }, (_, i) =>
        left[i] === right[i] ? '' : '− ' + (left[i] ?? '') + '\n+ ' + (right[i] ?? ''),
      ).filter(Boolean);
      show(
        ((100 * diff) / w / h).toFixed(2) +
          '% changed pixels in red at matched size · ' +
          lines.length +
          ' differing text lines\n' +
          lines.join('\n').slice(0, 12000),
      );
    } finally {
      signal.removeEventListener('abort', stop);
      await task.destroy();
    }
  }
  return (
    <>
      <strong>
        {s.panel} · page {page + 1}
      </strong>
      {compare && (
        <label>
          Second PDF
          <input type="file" accept=".pdf" onChange={(e) => load(e.target.files?.[0])} />
        </label>
      )}
      {regionMode ? (
        region.map((n, i) => (
          <label key={i}>
            {['From X', 'From Y', 'To X', 'To Y'][i]} %
            <input
              type="number"
              value={n}
              onChange={(e) =>
                set(region.map((v, j) => (j === i ? clamp(Number(e.target.value), 0, 100) : v)))
              }
            />
          </label>
        ))
      ) : (
        <label>
          {compare ? 'Second page' : 'Image number'}
          <input
            type="number"
            value={num}
            min={1}
            onChange={(e) => choose(Math.max(1, Math.round(Number(e.target.value))))}
          />
        </label>
      )}
      <button disabled={compare && !other} onClick={() => void s.run(inspect)}>
        Run {s.panel.toLowerCase()}
      </button>
      {info && <p style={{ whiteSpace: 'pre-wrap' }}>{info}</p>}
      {result && (
        <>
          <img alt="Review output" style={{ maxHeight: 150, maxWidth: '100%' }} src={result} />
          <button
            onClick={() =>
              void fetch(result)
                .then((r) => r.blob())
                .then((blob) => download(blob, 'page-' + (page + 1) + '.png'))
            }
          >
            Download PNG
          </button>
          {s.panel === 'Snip and pin' && (
            <button onClick={() => s.reader.setPin(result)}>Pin snapshot</button>
          )}
        </>
      )}
    </>
  );
}
export function Pin({ s }: { s: Studio }) {
  const box = useRef<HTMLDivElement>(null);
  if (!s.reader.pin) return null;
  return (
    <div ref={box} className="desk-pin">
      <button onClick={() => s.reader.setPin('')}>Unpin</button>
      <img src={s.reader.pin} alt="Pinned snippet" />
    </div>
  );
}
