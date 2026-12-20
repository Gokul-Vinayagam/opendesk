import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { putFile } from '../../lib/storage';
import { importPresentation } from './import';
import { saveDeck, type Deck } from './model';
export default function ImportPanel() {
  const [progress, setProgress] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [preview, setPreview] = useState<Deck>();
  const control = useRef<AbortController>();
  const navigate = useNavigate();
  useEffect(() => () => control.current?.abort(), []);
  const open = async (file: File) => {
    const c = new AbortController();
    control.current?.abort();
    control.current = c;
    setBusy(true);
    setProgress('Reading presentation…');
    setError('');
    setPreview(undefined);
    try {
      const d = await importPresentation(file, c.signal, (text) => {
        if (control.current === c) setProgress(text);
      });
      c.signal.throwIfAborted();
      await putFile({
        id: crypto.randomUUID(),
        name: file.name,
        blob: file,
        type: file.type,
        size: file.size,
        updatedAt: Date.now(),
        starred: false,
      });
      if (!c.signal.aborted) setPreview(d);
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
      if (control.current === c) setBusy(false);
    }
  };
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
      <label>
        Open PPTX or OpenDesk presentation
        <input
          type="file"
          accept=".pptx,.openslides"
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
      {error && <p role="alert">{error}</p>}
      {preview && (
        <div>
          <h3>Review imported presentation</h3>
          <p>
            {preview.slides.length} slides ·{' '}
            {preview.slides.reduce((n, s) => n + s.items.length, 0)} editable objects
          </p>
          <p>
            PPTX import supports basic text, rectangles, ellipses, embedded PNG/JPEG images, simple
            tables, column/line/pie charts, notes and embedded WAV, MP3, OGG, MP4 or WebM clips up
            to 8 MB each when your browser can decode them. External media is refused. Playback
            timing and synchronized captions are not imported. Fonts, theme inheritance, mixed text
            formatting, transparency, master artwork and transitions may differ. Slides fit a 16:9
            canvas. Complex objects are refused when detected. The original file is retained; review
            every slide before sharing.
          </p>
          <button
            onClick={() =>
              void saveDeck(preview)
                .then(() => navigate('/slides/?id=' + preview.id))
                .catch((e) => setError(String(e)))
            }
          >
            Create editable copy
          </button>
          <button onClick={() => setPreview(undefined)}>Discard preview</button>
        </div>
      )}
    </section>
  );
}
