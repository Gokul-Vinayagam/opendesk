import WriterLive from './WriterLive';
import Conflict from '../projects/Conflict';
import { useDesk, WriterContext } from './desk/context';
import { SecondView } from './desk/Views';
import { lazy, Suspense } from 'react';
import { usePanelPreload } from './usePanelPreload';
const Panel = lazy(() => import('./desk/Panel'));
import { useEffect, useRef, useState } from 'react';
import { useEditor } from '@tiptap/react';
import { Link } from 'react-router-dom';
import { useWriter } from './useWriter';
import { writerExtensions } from './extensions';
import { dimensions, plainText, writerType, type WriterNode } from './model';
import { outline } from './inspect';
import { listCards, type FileInfo } from '../../lib/storage';
import { useWriterExports } from './useWriterExports';
import WriterHeader from './WriterHeader';
import WriterRibbon from './WriterRibbon';
import WriterGuard from './WriterGuard';
import WriterPaper from './WriterPaper';
import { safeHtml } from './sanitize';
import WriterCounts from './WriterCounts';
import PrintPreview from './PrintPreview';
export default function WriterEditor({ id }: { id: string }) {
  const state = useWriter(id);
  usePanelPreload();
  const { value, status, change, flush } = state;
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [ruler, setRuler] = useState(true);
  const toggleOutline = () => {
    setFocus(false);
    setOutlineOpen((v) => !v);
  };
  const [version, setVersion] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [focus, setFocus] = useState(false);
  const [recent, setRecent] = useState<FileInfo[]>([]);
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
    onTransaction: ({ transaction }) => {
      if (transaction.storedMarksSet) setVersion((v) => v + 1);
    },
    onSelectionUpdate: () => setVersion((v) => v + 1),
  });
  const exports = useWriterExports(value, editor, flush);
  const desk = useDesk(state, editor, exports, setZoom);
  useEffect(() => {
    if (editor && value && !initialized.current) {
      editor.commands.setContent(value.body, { emitUpdate: false });
      initialized.current = true;
      setVersion((v) => v + 1);
    }
  }, [editor, value]);
  useEffect(() => {
    void listCards().then((files) =>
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
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !document.querySelector('dialog[open]')
      ) {
        if (desk.reading) desk.toggle('Read mode');
        else if (focus) setFocus(false);
        else setOutlineOpen(false);
      }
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
  const headings = outlineOpen ? outline(editor) : [];
  const [, pageHeight] = dimensions(value.setup);
  const estimate = Math.max(
    1,
    Math.ceil((height - 1) / (((pageHeight - 2 * value.setup.margin) * 96) / 25.4)),
  );
  void version;
  return (
    <WriterContext.Provider value={desk}>
      <section
        data-modes={desk.modes.join('|')}
        className={'writer-workspace' + (focus ? ' writer-focus' : '')}
      >
        <Conflict fork={state.fork} ready={state.status === 'Saved' && !exports.busy} />
        <WriterHeader
          live={!state.fork && <WriterLive state={state} editor={editor} busy={!!exports.busy} />}
          doc={value}
          status={status}
          rename={(name) => change((d) => ({ ...d, name }))}
          actions={exports}
          recent={recent}
        />
        {!desk.reading && (
          <WriterRibbon
            editor={editor}
            setup={value.setup}
            change={(setup) => change((d) => ({ ...d, setup }))}
            actions={exports}
            save={() => void flush().catch(() => {})}
            zoom={zoom}
            setZoom={setZoom}
            setFocus={setFocus}
            outline={outlineOpen}
            toggleOutline={toggleOutline}
            ruler={ruler}
            toggleRuler={() => setRuler((v) => !v)}
          />
        )}
        {exports.busy && (
          <span className="writer-message" role="status">
            {exports.busy} <button onClick={exports.cancel}>Cancel export</button>
          </span>
        )}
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
          {outlineOpen && (
            <aside className="writer-outline" aria-label="Document outline">
              <h2>
                Outline
                <button
                  aria-label="Close outline"
                  title="Close outline"
                  onClick={() => setOutlineOpen(false)}
                >
                  ×
                </button>
              </h2>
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
          )}
          {desk.modes.includes('Split window') && <SecondView />}
          <WriterPaper editor={editor} doc={value} zoom={zoom} paper={paper} ruler={ruler} />
        </div>
        <WriterCounts
          text={text}
          paragraphs={value.body.content?.filter((n) => n.type === 'paragraph').length || 0}
          pages={estimate}
          zoom={zoom}
          setZoom={setZoom}
          focus={focus}
          setFocus={setFocus}
          outline={outlineOpen && !focus}
          toggleOutline={toggleOutline}
        />
        {exports.preview && (
          <PrintPreview preview={exports.preview} close={() => exports.setPreview(undefined)} />
        )}
        {desk.panel && (
          <Suspense fallback={<span role="status">Opening…</span>}>
            <Panel key={desk.panel} />
          </Suspense>
        )}
        <WriterGuard
          pending={status !== 'Saved' || !!exports.busy}
          flush={flush}
          cancel={exports.cancel}
        />
      </section>
    </WriterContext.Provider>
  );
}
