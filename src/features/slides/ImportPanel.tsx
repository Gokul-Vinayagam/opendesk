import PowerPointText from './PowerPointText';
import { powerpointSource, type Source } from './preserve';
import { FolderOpen } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getFile, putFile } from '../../lib/storage';
import { importPresentation } from './import';
import { saveDeck, type Deck } from './model';
export default function ImportPanel({ source }: { source: string | null }) {
  const [type, setType] = useState(''),
    [progress, setProgress] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [preview, setPreview] = useState<Deck>();
  const [original, setOriginal] = useState<Source>(),
    [editing, setEditing] = useState(false);
  const control = useRef<AbortController>();
  const navigate = useNavigate();
  useEffect(() => () => control.current?.abort(), []);
  const open = async (file: File, stored = false) => {
    const c = new AbortController();
    control.current?.abort();
    control.current = c;
    setBusy(true);
    setProgress('Reading presentation…');
    setError('');
    setPreview(undefined);
    setOriginal(undefined);
    setEditing(false);
    let original: Source | undefined;
    try {
      const d = await importPresentation(
        file,
        c.signal,
        (text) => {
          if (control.current === c) setProgress(text);
        },
        (entries) => {
          try {
            original = powerpointSource(entries, file.name);
          } catch {
            /* Only offer direct editing for supported packages. */
          }
        },
      );
      c.signal.throwIfAborted();
      if (!stored)
        await putFile({
          id: crypto.randomUUID(),
          name: file.name,
          blob: file,
          type: file.type,
          size: file.size,
          updatedAt: Date.now(),
          starred: false,
        });
      if (!c.signal.aborted) {
        setType(file.name.split('.').pop()?.toLowerCase() ?? '');
        setPreview(d);
      }
    } catch (e) {
      if (control.current === c)
        setError(
          c.signal.aborted
            ? 'Import cancelled.'
            : e instanceof Error
              ? e.message
              : 'Import failed.',
        );
    } finally {
      if (control.current === c && !c.signal.aborted) {
        setOriginal(original);
        setBusy(false);
      } else if (control.current === c) setBusy(false);
    }
  };
  useEffect(() => {
    if (!source) return;
    let active = true;
    void getFile(source)
      .then((record) => {
        if (!active || control.current) return;
        if (!record || !/[.](ppt|pptx|odp)$/i.test(record.name)) throw new Error();
        void open(new File([record.blob], record.name, { type: record.type }), true);
      })
      .catch(() => {
        if (active)
          setError(
            'This presentation is unavailable on this device. Choose a local file to continue.',
          );
      });
    return () => {
      active = false;
    };
  }, [source]);
  return (
    <section
      aria-label="Import presentation"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        if (file) void open(file);
      }}
    >
      <label className="suite-upload">
        <FolderOpen size={18} /> Open presentation
        <input
          aria-label="Open PPTX, ODP or OpenDesk presentation · PPT text recovery"
          type="file"
          accept=".ppt,.pptx,.openslides,.odp"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void open(f);
            e.target.value = '';
          }}
        />
      </label>
      {busy && (
        <>
          <p role="status">{progress}</p>
          <button onClick={() => control.current?.abort()}>Cancel import</button>
        </>
      )}
      {error && (
        <p role="alert">
          {original ? 'Full canvas import unavailable. ' : ''}
          {error}
        </p>
      )}
      {original && (
        <div className="pptx-choice">
          <button className="primary-button" onClick={() => setEditing(true)}>
            Edit text · Keep formatting
          </button>
          <p>
            Edit slide text and save a separate PPTX with the original layouts, media and
            animations. Embedded content and external links remain in the copy. Only open trusted
            files.
          </p>
        </div>
      )}
      {editing && original && <PowerPointText source={original} close={() => setEditing(false)} />}
      {preview && (
        <div className="import-review">
          <h3>Review imported presentation</h3>
          <p>
            {preview.slides.length} slides ·{' '}
            {preview.slides.reduce((n, s) => n + s.items.length, 0)} editable objects
          </p>
          {type === 'ppt' && (
            <p role="status">
              PPT text recovery only. Check for missing content or overflow. Layout, images, notes,
              animations and macros are excluded. Use PPTX for richer editing.
            </p>
          )}
          {type === 'odp' && (
            <p>
              ODP imports basic text, rectangles, ellipses, PNG/JPEG images, simple tables and
              notes. Styles and page layout may differ. Basic fade entrances are supported. Slide
              transitions and complex timing are omitted.
            </p>
          )}
          {type === 'pptx' && (
            <p>
              Create editable copy rebuilds the slides for canvas editing. Supported PPTX objects
              include basic text and shapes, PNG/JPEG images, simple tables, column/line/pie charts,
              notes and browser-compatible embedded media up to 8 MB each. Standard slide
              transitions and advance timings import where supported. Text runs, theme artwork and
              timing may differ. Only simple fade entrances import. Synchronized captions are
              omitted.
            </p>
          )}
          <p>The original is retained. Review each slide on the 16:9 canvas before sharing.</p>
          <div className="review-actions">
            <button
              className="primary-button"
              onClick={() =>
                void saveDeck(preview)
                  .then(() => navigate('/slides/?id=' + preview.id))
                  .catch((e) => setError(String(e)))
              }
            >
              Create editable copy
            </button>
            <button
              onClick={() => {
                setPreview(undefined);
                setOriginal(undefined);
              }}
            >
              Discard preview
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
