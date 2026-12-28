import { useEffect, useState, type RefObject } from 'react';
import { pageSlices, printGroups } from './pagination';
import { paperDesign } from './desk/layout';
import { dimensions, type PageSetup } from './model';
export default function PageMap({
  paper,
  setup,
  zoom,
}: {
  paper: RefObject<HTMLDivElement>;
  setup: PageSetup;
  zoom: number;
}) {
  const [starts, set] = useState<number[]>([]),
    [error, say] = useState('');
  useEffect(() => {
    const root = paper.current,
      body = root?.querySelector<HTMLElement>('.writer-prose');
    if (!body || !root) return;
    const editor = body,
      page = root;
    let timer = 0;
    function measure() {
      const d = paperDesign(setup);
      const [, height] = dimensions(setup);
      const box = editor.getBoundingClientRect(),
        top = page.getBoundingClientRect().top;
      const scale = box.width / editor.offsetWidth;
      if (!(scale > 0)) return;
      const forced: number[] = [],
        bounds: number[] = [],
        lines: { start: number; end: number }[] = [];
      for (const child of editor.querySelectorAll(
        'p,h1,h2,h3,h4,h5,h6,li,tr,img,pre,[data-page-break],[data-section-break]',
      )) {
        const rect = child.getBoundingClientRect();
        if (child.matches('[data-page-break],[data-section-break]'))
          forced.push(rect.top - box.top);
        bounds.push(rect.bottom - box.top);
        if (!child.matches('p,h1,h2,h3,h4,h5,h6,pre')) continue;
        const range = document.createRange();
        range.selectNodeContents(child);
        for (const line of Array.from(range.getClientRects())) {
          if (line.height > 0) {
            bounds.push(line.bottom - box.top);
            lines.push({ start: line.top - box.top, end: line.bottom - box.top });
          }
        }
      }
      try {
        const slices = pageSlices(
          box.height,
          (((height - d.top - d.bottom) * 96) / 25.4) * scale,
          bounds,
          forced,
          [...printGroups(editor, []), ...lines],
          500,
        );
        set(slices.map((x) => (x.start + box.top - top) / scale));
        say('');
      } catch {
        set([]);
        say('Page guide unavailable for this document.');
      }
    }
    function refresh() {
      clearTimeout(timer);
      timer = window.setTimeout(measure, 350);
    }
    const size = new ResizeObserver(refresh);
    const changes = new MutationObserver(refresh);
    size.observe(editor);
    changes.observe(editor, { characterData: true, subtree: true, childList: true });
    refresh();
    return () => {
      clearTimeout(timer);
      size.disconnect();
      changes.disconnect();
    };
  }, [paper, setup, zoom]);
  if (error) return <small>{error}</small>;
  if (starts.length <= 1) return null;
  const first = paperDesign(setup).start;
  return (
    <>
      <div
        style={{ position: 'absolute', left: 0, top: 0, width: '100%', pointerEvents: 'none' }}
        aria-hidden="true"
      >
        {starts.map((y, i) => (
          <span
            id={'writer-guide-' + i}
            key={i}
            style={{
              position: 'absolute',
              top: y,
              left: 1,
              width: '7mm',
              fontSize: '11px',
              color: '#575757',
              borderTop: '2px solid #888',
              textAlign: 'center',
            }}
          >
            {i + first}
          </span>
        ))}
      </div>
      <select
        style={{
          position: 'absolute',
          right: 0,
          top: 0,
          maxWidth: '42%',
          padding: '4px',
          background: '#fff',
          color: '#202124',
          border: '1px solid #999',
          borderRadius: 5,
        }}
        value=""
        aria-label="Jump to approximate page"
        onChange={(e) =>
          document
            .getElementById('writer-guide-' + e.target.value)
            ?.scrollIntoView({ block: 'start' })
        }
      >
        <option value="" disabled>
          Go to page…
        </option>
        {starts.map((_, i) => (
          <option key={i} value={i}>
            Page {i + first}
          </option>
        ))}
      </select>
    </>
  );
}
