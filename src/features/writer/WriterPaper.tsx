import { runningFooter } from './pageNumber';
import { useState } from 'react';
import LivePages from './LivePages';
import PageMap from './PageMap';
import { paperDesign, surface } from './desk/layout';
import { EditorContent, type Editor } from '@tiptap/react';
import type { RefObject } from 'react';
import type { WriterDocument } from './model';
import { dimensions } from './model';
import { notes } from './inspect';
export default function WriterPaper({
  editor,
  doc,
  zoom,
  paper,
  ruler,
}: {
  editor: Editor;
  doc: WriterDocument;
  zoom: number;
  paper: RefObject<HTMLDivElement>;
  ruler: boolean;
}) {
  const [width, height] = dimensions(doc.setup);
  const d = paperDesign(doc.setup);
  const [enabled, toggle] = useState(false),
    [total, count] = useState(1),
    [number, setPage] = useState(0);
  const supported = d.columns === 1 && d.direction === 'ltr';
  const paged = enabled && supported;
  const current =
    doc.setup.first && (!paged || number === 0)
      ? doc.setup.first
      : paged && number % 2 && doc.setup.even
        ? doc.setup.even
        : doc.setup;
  const footnotes = notes(editor);
  return (
    <div className="writer-paper-wrap">
      {supported && (
        <LivePages
          editor={editor}
          paper={paper}
          paged={paged}
          toggle={toggle}
          start={d.start}
          number={number}
          total={total}
          count={count}
          format={d.numbering}
          setPage={setPage}
        />
      )}
      <div className="w-sheet" style={{ width: width + 'mm', zoom: zoom / 100 }}>
        {ruler && (
          <div className="w-ruler" aria-hidden style={{ paddingInline: doc.setup.margin + 'mm' }}>
            <div>
              {Array.from({ length: Math.floor((width - 2 * doc.setup.margin) / 10) }, (_, i) => (
                <span key={i}>{i + 1}</span>
              ))}
            </div>
          </div>
        )}
        <div
          ref={paper}
          className={
            'writer-paper' +
            (paged ? ' live-sheet' : '') +
            (d.lines ? ' wd-lines' : '') +
            (d.grid ? ' wd-genko' : '') +
            (d.border ? ' wd-outline' : '') +
            (d.separator ? '' : ' wd-no-separator')
          }
          onClick={(event) => {
            if (event.target === event.currentTarget) editor.commands.focus('end');
          }}
          style={{
            position: 'relative',
            width: '100%',
            minHeight: height + 'mm',
            ...surface(doc.setup),
            ...{ '--page-area': height - d.top - d.bottom + 'mm' },
            padding: [d.top, d.right, d.bottom, d.left].join('mm ') + 'mm',
            fontSize: '16px',
          }}
        >
          {d.watermark && (
            <div aria-hidden="true" className="wd-watermark">
              {d.watermark}
            </div>
          )}
          {ruler && !paged && <PageMap paper={paper} setup={doc.setup} zoom={zoom} />}
          <div className="w-corners" aria-hidden />
          <div className="writer-page-header">{current.header}</div>
          <EditorContent editor={editor} />
          {footnotes.length > 0 && (
            <aside className="writer-endnotes">
              <h2>Notes</h2>
              {footnotes.map((note, i) => (
                <p key={i}>
                  <sup>{note.number}</sup> {note.text}
                </p>
              ))}
            </aside>
          )}
          <div className="writer-page-footer">
            {runningFooter(
              current.footer,
              current.numbers,
              paged ? number : 0,
              d.start,
              total,
              paged && !!doc.setup.totalPages,
              d.numbering,
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
