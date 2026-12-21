import { useEffect, useState } from 'react';
import type { Studio } from '../useStudio';
import { safeText, type Mark } from '../studioTypes';
import { download, pageRows } from './convert';

function readNotes(text: string, count: number) {
  const data: unknown = JSON.parse(text);
  if (!Array.isArray(data) || data.length > 1000) throw Error();
  return data.map((m: Mark) => {
    if (
      ![
        'highlight',
        'underline',
        'strike',
        'text',
        'note',
        'rectangle',
        'ellipse',
        'line',
        'arrow',
        'stamp',
        'ink',
      ].includes(m.kind) ||
      ![m.x, m.y, m.width, m.height, m.fontSize].every(Number.isFinite) ||
      m.x < 0 ||
      m.y < 0 ||
      m.width <= 0 ||
      m.height <= 0 ||
      m.x + m.width > 1.001 ||
      m.y + m.height > 1.001 ||
      m.fontSize <= 0 ||
      m.fontSize > 0.25 ||
      !Number.isInteger(m.page) ||
      m.page < 0 ||
      m.page >= count ||
      typeof m.text !== 'string' ||
      m.text.length > 4000 ||
      !safeText(m.text) ||
      !/^#[\da-f]{6}$/i.test(m.color) ||
      m.image !== undefined ||
      (m.kind === 'ink' &&
        (!Array.isArray(m.points) ||
          m.points.length < 2 ||
          m.points.length > 5000 ||
          m.points.some((p) => ![p.x, p.y].every((v) => Number.isFinite(v) && v >= 0 && v <= 1))))
    )
      throw Error();
    return { ...m, id: crypto.randomUUID() };
  });
}
export default function Review({ s }: { s: Studio }) {
  const { page, selectPage, pages } = s.reader;
  const [existing, load] = useState<string[]>([]);
  const [text, write] = useState('');
  useEffect(() => {
    let ok = true;
    void s
      .pdf!.getPage(page + 1)
      .then((p) => p.getAnnotations())
      .then((arr: unknown[]) => {
        if (ok)
          load(
            arr.flatMap((e) =>
              e &&
              typeof e === 'object' &&
              'contentsObj' in e &&
              e.contentsObj &&
              typeof e.contentsObj === 'object' &&
              'str' in e.contentsObj
                ? [String(e.contentsObj.str)]
                : [],
            ),
          );
      })
      .catch(() => {
        if (ok) load(['Could not read existing annotations.']);
      });
    return () => {
      ok = false;
    };
  }, [page, s.pdf]);
  const notes = s.marks.filter((m) => !m.image && m.kind !== 'redact');
  if (s.panel === 'Export comments')
    return (
      <>
        <p>
          Export {notes.length} current OpenDesk annotations. Signatures, image marks, redactions
          and previously flattened objects are excluded.
        </p>
        <button
          disabled={!notes.length}
          onClick={() =>
            download(
              new Blob([JSON.stringify(notes)], { type: 'application/json' }),
              'comments.json',
            )
          }
        >
          Download comments JSON
        </button>
      </>
    );
  if (s.panel === 'Import comments')
    return (
      <label>
        Import OpenDesk comments JSON
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              if (file.size > 2000000 || s.pageDirty) throw Error();
              const items = readNotes(await file.text(), s.pdf!.numPages);
              s.setMarks((prev) => [...prev, ...items]);
              s.reader.hideMarks(false);
              s.show('Manage comments');
            } catch {
              s.report('Use a valid OpenDesk comments file under 2 MB with the saved page order.');
            }
          }}
        />
      </label>
    );
  if (s.panel === 'Highlight text')
    return (
      <>
        <p>Select text on a page and use the button below. Check highlighting before saving.</p>
        <button
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            const selection = window.getSelection();
            if (!selection?.rangeCount || selection.isCollapsed)
              return s.report('Select text in a PDF page first.');
            const range = selection.getRangeAt(0);
            const el = range.startContainer.parentElement?.closest<HTMLElement>('.desk-text');
            if (!el || !el.contains(range.endContainer))
              return s.report('Select text on a single page.');
            const box = el.getBoundingClientRect();
            const rects = Array.from(range.getClientRects()).filter((r) => r.width && r.height);
            if (!rects.length || rects.length > 100) return s.report('Select a shorter passage.');
            for (const r of rects) {
              const x = Math.max(0, (r.left - box.left) / box.width),
                y = Math.max(0, (r.top - box.top) / box.height);
              if (x < 1 && y < 1)
                s.add(
                  'highlight',
                  Number(el.closest<HTMLElement>('[data-page]')!.dataset.page) - 1,
                  {
                    x,
                    y,
                    width: Math.min(1 - x, r.width / box.width),
                    height: Math.min(1 - y, r.height / box.height),
                  },
                );
            }
            selection.removeAllRanges();
          }}
        >
          Highlight selection
        </button>
      </>
    );
  if (s.panel === 'Callout')
    return (
      <>
        <label>
          Callout text
          <input value={text} onChange={(e) => write(e.target.value)} />
        </label>
        <button
          disabled={!text || !safeText(text)}
          onClick={() => {
            s.add('arrow', page, { x: 0.32, y: 0.28, width: 0.15, height: 0.14 });
            s.add('note', page, { x: 0.15, y: 0.2, text });
          }}
        >
          Place note and arrow
        </button>
      </>
    );
  return (
    <>
      <strong>Review · {s.marks.length} unsaved marks</strong>
      <button onClick={() => s.add('note', page)}>Add note</button>
      {s.marks.map((m, i) => (
        <button
          key={m.id}
          onClick={() => {
            selectPage(pages.findIndex((p) => p.index === m.page));
            s.select(m.id);
            s.show('Markup');
            s.reader.hideMarks(false);
          }}
        >
          Page {m.page + 1} · {m.kind} {i + 1} {m.text.slice(0, 40)}
        </button>
      ))}
      <p>Existing comments on this page (read only) · {existing.length}</p>
      {existing.map((n, i) => (
        <span key={i}>{n}</span>
      ))}
      <button
        onClick={() =>
          void pageRows(s.pdf!, page)
            .then((lines) => write(lines.map((x) => x.join(' ')).join('\n')))
            .catch(() => s.report('No extractable text.'))
        }
      >
        Show page text
      </button>
      {text && <textarea readOnly aria-label="Page text" value={text} />}
    </>
  );
}
