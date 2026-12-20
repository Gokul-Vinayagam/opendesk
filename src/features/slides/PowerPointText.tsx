import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Undo2, X } from 'lucide-react';
import { downloadFile, importFiles, type StoredFile } from '../../lib/storage';
import { textRuns, writeCopy, type Changes, type Source } from './preserve';
import WriterGuard from '../writer/WriterGuard';
import './preserve.css';

export default function PowerPointText({
  source,
  close,
  fullEditor,
}: {
  source: Source;
  close: () => void;
  fullEditor?: () => void;
}) {
  const word = source.format === 'docx',
    excel = source.format === 'xlsx';
  const app = word ? 'Word' : excel ? 'Excel' : 'PowerPoint',
    unit = word ? 'section' : excel ? 'worksheet' : 'slide';
  const ext = source.format?.toUpperCase() ?? 'PPTX';
  const dialog = useRef<HTMLDialogElement>(null),
    confirm = useRef<HTMLDialogElement>(null),
    controller = useRef<AbortController>();
  const [slide, setSlide] = useState(0),
    [changes, setChanges] = useState<Changes>(new Map()),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [saved, setSaved] = useState<StoredFile>();
  const [dirty, setDirty] = useState(false);
  const { runs, warning } = useMemo(() => {
    try {
      return { runs: textRuns(source, slide), warning: '' };
    } catch (e) {
      return {
        runs: [],
        warning:
          e instanceof Error ? e.message : 'Unreadable section. It will be copied unchanged.',
      };
    }
  }, [source, slide]);
  const [batch, setBatch] = useState(0);
  const current = changes.get(slide);
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => {
      controller.current?.abort();
      modal.close();
    };
  }, []);
  function select(index: number) {
    setSlide(index);
    setBatch(0);
  }
  function edit(index: number, text: string, initial: string) {
    const next = new Map(changes),
      edits = new Map(current);
    if (text === initial) edits.delete(index);
    else edits.set(index, text);
    if (edits.size) next.set(slide, edits);
    else next.delete(slide);
    setChanges(next);
    setDirty(next.size > 0);
    setSaved(undefined);
    setError('');
  }
  async function save() {
    if (busy) throw new Error('Save in progress');
    const c = new AbortController();
    controller.current = c;
    setBusy(true);
    setError('');
    try {
      const file = await writeCopy(source, changes, c.signal);
      c.signal.throwIfAborted();
      const [copy] = await importFiles([file]);
      setSaved(copy);
      setDirty(false);
    } catch (e) {
      setError(
        c.signal.aborted
          ? 'Cancelled. Your edits are still available.'
          : e instanceof Error
            ? e.message
            : 'Could not save. Check local storage.',
      );
      throw e;
    } finally {
      setBusy(false);
    }
  }
  function leave() {
    if (busy) return;
    if (dirty) confirm.current?.showModal();
    else close();
  }
  return (
    <dialog
      className="powerpoint-text"
      ref={dialog}
      aria-label={'Edit ' + app + (excel ? ' cells' : ' text')}
      onCancel={(event) => {
        event.preventDefault();
        leave();
      }}
    >
      <header>
        <div>
          <strong>{source.name}</strong>
          <small>Keep {app} formatting</small>
        </div>
        <button
          disabled={busy || !dirty}
          className="primary-button"
          onClick={() => void save().catch(() => {})}
        >
          Save {ext} copy
        </button>
        <button
          aria-label="Close text editor"
          title="Close text editor"
          disabled={busy}
          onClick={leave}
        >
          <X size={18} />
        </button>
      </header>
      <nav aria-label={unit + ' navigation'}>
        <button
          title={'Previous ' + unit}
          aria-label={'Previous ' + unit}
          disabled={!slide}
          onClick={() => select(slide - 1)}
        >
          <ChevronLeft size={18} />
        </button>
        <select
          aria-label={'Choose ' + unit}
          value={slide}
          onChange={(e) => select(Number(e.target.value))}
        >
          {source.paths.map((path, i) => (
            <option key={path} value={i}>
              {source.labels?.[i] ?? 'Slide ' + (i + 1) + ' of ' + source.paths.length}
              {changes.has(i) ? ' •' : ''}
            </option>
          ))}
        </select>
        <button
          title={'Next ' + unit}
          aria-label={'Next ' + unit}
          disabled={slide + 1 === source.paths.length}
          onClick={() => select(slide + 1)}
        >
          <ChevronRight size={18} />
        </button>
        {fullEditor && (
          <button className="secondary-button" disabled={busy || dirty} onClick={fullEditor}>
            Open original in {excel ? 'Sheets' : 'Writer'}
          </button>
        )}
        <span>
          {changes.size} {unit}
          {changes.size === 1 ? '' : 's'} edited
        </span>
      </nav>
      {busy && (
        <div role="status">
          Checking copy… <progress aria-label="Checking copy" />{' '}
          <button onClick={() => controller.current?.abort()}>Cancel</button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {saved && (
        <div role="status">
          Saved in All files{' '}
          <button onClick={() => downloadFile(saved)}>
            <Download size={16} />
            Download {ext}
          </button>
        </div>
      )}
      <section key={slide + '-' + batch}>
        <p>
          {excel ? (
            'Edit ordinary text or raw numbers, including date serials. Formulas, rich text and charts are kept. Recalculate formulas in Excel before using results.'
          ) : word ? (
            'Edit one text style at a time. Tables, pictures and layout stay in the copy. Longer text may change pagination. Fields and protected controls are excluded.'
          ) : (
            <>
              Edit text in its original formatting runs. Each box keeps its own style. Longer text
              may wrap or overflow in PowerPoint. Graphics, effects and other objects stay in the
              file and are not previewed here.
            </>
          )}
        </p>
        {runs.length === 0 && (
          <p>
            {warning || 'No editable entries in this ' + unit + '. It will be copied unchanged.'}
          </p>
        )}
        {runs.slice(batch, batch + 80).map((run, i) => (
          <div key={run.index}>
            <label>
              <span>
                {run.name}
                {!excel && ' · Text ' + (batch + i + 1)}
              </span>
              <textarea
                disabled={busy}
                rows={2}
                maxLength={32767}
                aria-label={excel ? run.name : 'Text ' + (batch + i + 1)}
                style={{
                  fontWeight: run.bold ? 700 : 400,
                  fontStyle: run.italic ? 'italic' : 'normal',
                }}
                value={current?.get(run.index) ?? run.text}
                onChange={(e) => edit(run.index, e.target.value.replace(/[\r\n]+/g, ' '), run.text)}
              />
            </label>
            <button
              title="Restore original text"
              aria-label={'Restore text ' + (batch + i + 1)}
              disabled={busy || !current?.has(run.index)}
              onClick={() => edit(run.index, run.text, run.text)}
            >
              <Undo2 size={16} />
            </button>
          </div>
        ))}
        {batch > 0 && <button onClick={() => setBatch(batch - 80)}>Previous text blocks</button>}
        {batch + 80 < runs.length && (
          <button onClick={() => setBatch(batch + 80)}>More text blocks</button>
        )}
      </section>
      <dialog ref={confirm} className="confirm-dialog" aria-label="Discard text changes?">
        <h2>Discard unsaved changes?</h2>
        <button onClick={() => confirm.current?.close()}>Keep editing</button>
        <button onClick={close}>Discard changes</button>
      </dialog>
      <WriterGuard
        pending={dirty || busy}
        cancel={() => controller.current?.abort()}
        flush={save}
      />
    </dialog>
  );
}
