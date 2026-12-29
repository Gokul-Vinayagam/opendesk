import { numeral, type NumberStyle } from '../../lib/numbering';
import { useEffect, type RefObject } from 'react';
import type { Editor } from '@tiptap/react';
import './livePages.css';
export default function LivePages({
  editor,
  paper,
  paged,
  toggle,
  number,
  start,
  setPage,
  format,
  total,
  count,
}: {
  editor: Editor;
  paper: RefObject<HTMLDivElement>;
  paged: boolean;
  toggle: (v: boolean) => void;
  number: number;
  start: number;
  format?: NumberStyle;
  total: number;
  count: (v: number) => void;
  setPage: (v: number) => void;
}) {
  useEffect(() => {
    const body = paper.current?.querySelector<HTMLElement>('.writer-prose');
    if (!body) return;
    if (!paged) {
      body.scrollLeft = 0;
      setPage(0);
      return;
    }
    let frame = 0;
    const measure = () => {
      if (!body.clientWidth) return;
      const width = body.clientWidth + 32;
      const pages = Math.max(1, Math.round((body.scrollWidth + 32) / width));
      count(pages);
      setPage(Math.min(pages - 1, Math.round(Math.abs(body.scrollLeft) / width)));
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(body);
    editor.on('update', schedule);
    body.addEventListener('scroll', schedule);
    body.addEventListener('load', schedule, true);
    schedule();
    return () => {
      observer.disconnect();
      editor.off('update', schedule);
      body.removeEventListener('scroll', schedule);
      body.removeEventListener('load', schedule, true);
      cancelAnimationFrame(frame);
    };
  }, [editor, paged, paper, setPage, count]);
  function jump(i: number) {
    const el = paper.current?.querySelector<HTMLElement>('.writer-prose');
    if (el) el.scrollLeft = i * (el.clientWidth + 32);
  }
  return (
    <div className="live-pages">
      <button type="button" aria-pressed={paged} onClick={() => toggle(!paged)}>
        Page view
      </button>
      {paged && (
        <>
          <button type="button" disabled={!number} onClick={() => jump(number - 1)}>
            Previous page
          </button>
          <select
            aria-label="Go to document page"
            value={number}
            onChange={(e) => jump(Number(e.target.value))}
          >
            {Array.from({ length: total }, (_, i) => (
              <option key={i} value={i}>
                Page {numeral(start + i, format)} · {i + 1} of {total}
              </option>
            ))}
          </select>
          <button type="button" disabled={number >= total - 1} onClick={() => jump(number + 1)}>
            Next page
          </button>
          <small>Editable pages · Check final breaks in Print preview.</small>
        </>
      )}
    </div>
  );
}
