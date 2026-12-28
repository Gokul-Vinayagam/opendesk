import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { X, ArrowLeftRight, Download } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { compare } from './library';
import { createOutput, type Summary, type Output } from './build';
import type { FileInfo } from '../../lib/storage';
import { fileSize } from '../../lib/fileFormat';

export function Modal({
  title,
  children,
  close,
  locked = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  locked?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      className="collection-modal"
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!locked) close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button aria-label="Close dialog" disabled={locked} onClick={close}>
          <X size={19} />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function Draft({
  initial,
  name,
  close,
}: {
  initial: Summary[];
  name: string;
  close: () => void;
}) {
  const [rows, set] = useState(initial),
    [title, rename] = useState(name),
    [mode, choose] = useState<Output>('Writer brief'),
    [error, report] = useState(''),
    [saving, lock] = useState(false);
  const navigate = useNavigate();
  async function save() {
    lock(true);
    try {
      navigate(await createOutput(mode, title, rows));
    } catch {
      report('Could not save the new file. Check local storage and try again.');
      lock(false);
    }
  }
  const edit = (i: number, key: 'summary' | 'actions', value: string) =>
    set(rows.map((r, j) => (i === j ? { ...r, [key]: value } : r)));
  return (
    <Modal title="Create from sources" close={close} locked={saving}>
      <p>
        Review extracted passages and possible action items. Edit the text before saving a new local
        file.
      </p>
      <label>
        Output title
        <input maxLength={80} value={title} onChange={(e) => rename(e.target.value)} />
      </label>
      <div className="group-tools">
        {(['Writer brief', 'Sheets tracker', 'Slides deck'] as const).map((m) => (
          <button key={m} aria-pressed={mode === m} onClick={() => choose(m)}>
            {m}
          </button>
        ))}
      </div>
      <p>
        {mode === 'Sheets tracker'
          ? 'One source list and a follow-up sheet. Each action line becomes a task with a status dropdown.'
          : mode === 'Slides deck'
            ? 'One cover and one editable slide per source. Long passages are shortened on screen and retained in speaker notes.'
            : 'Each source gets a heading and any follow-up notes.'}
      </p>
      {rows.map((r, i) => (
        <details key={r.file.id} open={rows.length === 1 || !!r.notice}>
          <summary>{r.file.name}</summary>
          {r.notice && <p>{r.notice}</p>}
          <label>
            Passages
            <textarea
              rows={4}
              maxLength={4000}
              value={r.summary}
              onChange={(e) => edit(i, 'summary', e.target.value)}
            />
          </label>
          <label>
            Actions, one per line
            <textarea
              rows={2}
              maxLength={2000}
              value={r.actions}
              onChange={(e) => edit(i, 'actions', e.target.value)}
            />
          </label>
        </details>
      ))}
      {error && <p role="alert">{error}</p>}
      <footer>
        <button
          disabled={!title.trim() || saving}
          className="primary-button"
          onClick={() => void save()}
        >
          {saving ? 'Saving…' : 'Create ' + mode}
        </button>
      </footer>
    </Modal>
  );
}
export type Passage = { file: FileInfo; text: string };
export function Reader({ initial, close }: { initial: Passage[]; close: () => void }) {
  const [flip, swap] = useState(false),
    [ignore, whitespace] = useState(false),
    [changesOnly, toggle] = useState(true);
  const [a, b] = flip ? [...initial].reverse() : initial;
  const diff = useMemo(() => {
    if (!b) return;
    try {
      return { lines: compare(a.text, b.text, ignore) };
    } catch (e) {
      return { error: String(e) };
    }
  }, [a, b, ignore]);
  const lines = diff?.lines ?? [];
  const added = lines.filter((l) => l.kind === 'add').length,
    removed = lines.filter((l) => l.kind === 'remove').length;
  return (
    <Modal title={b ? 'Compare text' : 'Text preview'} close={close}>
      <h3>{a.file.name}</h3>
      {b ? (
        <>
          <h3>→ {b.file.name}</h3>
          <div className="group-tools">
            <button onClick={() => swap(!flip)}>
              <ArrowLeftRight size={17} />
              Swap order
            </button>
            <label>
              <input type="checkbox" checked={ignore} onChange={() => whitespace(!ignore)} /> Ignore
              spacing
            </label>
            <label>
              <input type="checkbox" checked={changesOnly} onChange={() => toggle(!changesOnly)} />{' '}
              Changes only
            </label>
          </div>
          {diff?.error ? (
            <p role="alert">{diff.error}</p>
          ) : (
            <>
              <p role="status">
                {added || removed
                  ? added + ' added · ' + removed + ' removed'
                  : 'No text differences'}
              </p>
              <div className="compare-lines">
                {lines.map((l, i) =>
                  l.kind === 'same' && changesOnly ? null : (
                    <div data-change={l.kind} key={i}>
                      {l.kind === 'add' ? '+ ' : l.kind === 'remove' ? '− ' : '  '}
                      {l.text}
                    </div>
                  ),
                )}
              </div>
            </>
          )}
        </>
      ) : (
        <pre>{a.text}</pre>
      )}
    </Modal>
  );
}
export function Package({ blob, close }: { blob: Blob; close: () => void }) {
  const download = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const link = URL.createObjectURL(blob);
    download.current!.href = link;
    return () => URL.revokeObjectURL(link);
  }, [blob]);
  return (
    <Modal title="Archive ready" close={close}>
      <p>
        Original files with numbered names. Linked attachments and OCR scan assets are separate.
        This ZIP is unencrypted.
      </p>

      <a className="primary-button" ref={download} download="OpenDesk collection.zip">
        <Download size={18} />
        Download ZIP · {fileSize(blob.size)}
      </a>
    </Modal>
  );
}
