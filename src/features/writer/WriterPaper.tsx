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
}: {
  editor: Editor;
  doc: WriterDocument;
  zoom: number;
  paper: RefObject<HTMLDivElement>;
}) {
  const [width, height] = dimensions(doc.setup);
  const footnotes = notes(editor);
  return (
    <div className="writer-paper-wrap">
      <div
        ref={paper}
        className="writer-paper"
        style={{
          width: width + 'mm',
          minHeight: height + 'mm',
          padding: doc.setup.margin + 'mm',
          fontSize: '16px',
          zoom: zoom / 100,
        }}
      >
        <div className="writer-page-header">{doc.setup.header}</div>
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
        <div className="writer-page-footer">{doc.setup.footer}</div>
      </div>
    </div>
  );
}
