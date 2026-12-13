import { useEffect, useRef, useState } from 'react';
import { useEditor } from '@tiptap/react';
import { Link, useNavigate } from 'react-router-dom';
import { useWriter } from './useWriter';
import { writerExtensions } from './extensions';
import { dimensions, plainText, writerType, type WriterNode } from './model';
import { outline } from './inspect';
import { listFiles, type StoredFile } from '../../lib/storage';
import { useWriterExports } from './useWriterExports';
import WriterRibbon from './WriterRibbon';
import WriterGuard from './WriterGuard';
import WriterPaper from './WriterPaper';
import { safeHtml } from './sanitize';
import WriterCounts from './WriterCounts';
import PrintPreview from './PrintPreview';
export default function WriterEditor({ id }: { id: string }) {
  const state = useWriter(id);
  const { value, status, change, flush } = state;
  const navigate = useNavigate();
  const [version, setVersion] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [focus, setFocus] = useState(false);
  const [recent, setRecent] = useState<StoredFile[]>([]);
  const initialized = useRef(false);
  const paper = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const editor = useEditor({
    extensions: writerExtensions,
    content: '',
    editorProps: {
      attributes: {
        class: 'writer-prose',
        'aria-label': 'Document content',
        role: 'textbox',
        'aria-multiline': 'true',
        spellcheck: 'true',
      },
      handlePaste: (_view, event) => {
        if (event.clipboardData?.getData('text/html')) {
          event.preventDefault();
          editor
            ?.chain()
            .focus()
            .insertContent(safeHtml(event.clipboardData?.getData('text/html') ?? ''))
            .run();
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: e }) => {
      if (initialized.current) change((doc) => ({ ...doc, body: e.getJSON() as WriterNode }));
      setVersion((v) => v + 1);
    },
    onSelectionUpdate: () => setVersion((v) => v + 1),
  });
  const exports = useWriterExports(value, editor, flush);
  useEffect(() => {
    if (editor && value && !initialized.current) {
      editor.commands.setContent(value.body, { emitUpdate: false });
      initialized.current = true;
      setVersion((v) => v + 1);
    }
  }, [editor, value]);
  useEffect(() => {
    void listFiles().then((files) =>
      setRecent(files.filter((f) => f.type === writerType).slice(0, 8)),
    );
  }, [id]);
  useEffect(() => {
    if (!paper.current) return;
    const observer = new ResizeObserver((entries) => setHeight(entries[0].contentRect.height));
    observer.observe(paper.current);
    return () => observer.disconnect();
  }, [value?.id]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void flush();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'p') {
        event.preventDefault();
        void exports.run('print');
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  if (!value || !editor)
    return (
      <div className="content">
        <h1>Writer</h1>
        <p role={state.error ? 'alert' : 'status'}>{state.error || 'Opening document…'}</p>
        <Link to="/writer/">Back to Writer</Link>
      </div>
    );
  const text = plainText(value.body);
  const headings = outline(editor);
  const [, pageHeight] = dimensions(value.setup);
  const estimate = Math.max(
    1,
    Math.ceil(height / (((pageHeight - 2 * value.setup.margin) * 96) / 25.4)),
  );
  void version;
  return (
    <section className={'writer-workspace' + (focus ? ' writer-focus' : '')}>
      <header className="writer-heading">
        <div>
          <label className="writer-title">
            Document name
            <input
              value={value.name}
              maxLength={100}
              onChange={(e) => change((d) => ({ ...d, name: e.target.value }))}
              onBlur={() => {
                if (!value.name.trim()) change((d) => ({ ...d, name: 'Untitled document' }));
              }}
            />
          </label>
          <span role="status" className="writer-save">
            {status}
          </span>
        </div>
        <div className="writer-actions">
          <button onClick={() => void flush().catch(() => {})}>Save</button>
          <button
            onClick={() =>
              void exports.copy().then((next) => {
                if (next) navigate('/writer/?id=' + next);
              })
            }
          >
            Save copy
          </button>
          <button onClick={() => void exports.template()}>Save template</button>
          <Link to="/writer/">New / Open</Link>
          <Link to="/">All files</Link>
        </div>
      </header>
      <nav className="writer-doc-tabs" aria-label="Open documents">
        {recent.map((f) => (
          <Link
            key={f.id}
            aria-current={f.id === id ? 'page' : undefined}
            to={'/writer/?id=' + f.id}
          >
            {f.name.replace(/\.opendoc$/, '')}
          </Link>
        ))}
      </nav>
      <WriterRibbon
        editor={editor}
        setup={value.setup}
        change={(setup) => change((d) => ({ ...d, setup }))}
        error={exports.setError}
        zoom={zoom}
        setZoom={setZoom}
        focus={focus}
        setFocus={setFocus}
      />
      <div className="writer-export-bar">
        <strong>Export a copy</strong>
        {(['docx', 'pdf', 'html', 'txt'] as const).map((format) => (
          <button key={format} disabled={!!exports.busy} onClick={() => void exports.run(format)}>
            {format.toUpperCase()}
          </button>
        ))}
        <button disabled={!!exports.busy} onClick={() => void exports.run('print')}>
          Print preview
        </button>
        {exports.busy && (
          <span role="status">
            {exports.busy} <button onClick={exports.cancel}>Cancel export</button>
          </span>
        )}
      </div>
      {(state.error || exports.error) && (
        <p className="writer-message" role="alert">
          {state.error || exports.error}
        </p>
      )}
      {exports.notice && (
        <p className="writer-message" role="status">
          {exports.notice}
        </p>
      )}
      <div className="writer-body">
        <aside className="writer-outline">
          <h2>Outline</h2>
          {headings.length ? (
            headings.map((h) => (
              <button
                key={h.pos}
                style={{ paddingLeft: h.level * 8 }}
                onClick={() =>
                  editor
                    .chain()
                    .focus()
                    .setTextSelection(h.pos + 1)
                    .scrollIntoView()
                    .run()
                }
              >
                {h.text || 'Untitled heading'}
              </button>
            ))
          ) : (
            <p>Add headings to navigate your document.</p>
          )}
        </aside>
        <WriterPaper editor={editor} doc={value} zoom={zoom} paper={paper} />
      </div>
      <WriterCounts
        text={text}
        paragraphs={value.body.content?.filter((n) => n.type === 'paragraph').length || 0}
        pages={estimate}
      />
      {exports.preview && (
        <PrintPreview preview={exports.preview} close={() => exports.setPreview(undefined)} />
      )}
      <WriterGuard
        pending={status !== 'Saved' || !!exports.busy}
        flush={flush}
        cancel={exports.cancel}
      />
    </section>
  );
}
