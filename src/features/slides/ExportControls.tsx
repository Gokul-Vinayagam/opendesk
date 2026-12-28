import MovieExport from './MovieExport';
import { useState } from 'react';
import { approximated } from './pptxShow';
import type { RefObject } from 'react';
import { saveDeck, type Deck, type Slide } from './model';
import { downloadFile } from '../../lib/storage';
import { exportPresentation, exportPdf, exportImage } from './exports';
export default function ExportControls({
  d,
  s,
  busy,
  task,
  saveOutput,
  setMessage,
  exportHost,
}: {
  d: Deck;
  s: Slide;
  busy: boolean;
  task: (fn: (signal: AbortSignal) => Promise<void>) => Promise<void>;
  saveOutput: (b: Blob, n: string) => Promise<void>;
  setMessage: (s: string) => void;
  exportHost: RefObject<HTMLDivElement>;
}) {
  const [include, setInclude] = useState(false);
  const hidden = d.slides.some((s) => s.hidden);
  const pages = include ? d.slides : d.slides.filter((s) => !s.hidden);
  const fallbacks = d.slides.filter((s) => approximated(s.transition)).length;
  return (
    <div className="slide-tools">
      <button
        disabled={busy}
        onClick={() =>
          void task(async (signal) => {
            const bytes = await exportPresentation(d, signal);
            await saveOutput(
              new Blob([bytes], {
                type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
              }),
              d.name + '.pptx',
            );
          })
        }
      >
        Export PPTX
      </button>
      <button
        disabled={busy}
        onClick={() =>
          void task(async (signal) => {
            const bytes = await exportPresentation(d, signal, 'odp');
            await saveOutput(
              new Blob([bytes], { type: 'application/vnd.oasis.opendocument.presentation' }),
              d.name + '.odp',
            );
          })
        }
      >
        Export ODP
      </button>
      <button
        disabled={busy}
        onClick={() =>
          void task(async () => {
            const f = await saveDeck({ ...d, id: crypto.randomUUID() });
            downloadFile(f);
            setMessage('Native project downloaded.');
          })
        }
      >
        Export native project
      </button>
      <button
        data-format="PDF"
        disabled={busy || !pages.length}
        onClick={() =>
          void task(async (signal) => {
            await saveOutput(
              await exportPdf(exportHost.current!, { ...d, slides: pages }, signal, setMessage),
              d.name + '.pdf',
            );
          })
        }
      >
        Export PDF
      </button>
      <button
        data-format="PNG"
        disabled={busy}
        onClick={() =>
          void task(async (signal) => {
            await saveOutput(await exportImage(exportHost.current!, d, s, signal), s.name + '.png');
          })
        }
      >
        Export slide PNG
      </button>
      <MovieExport
        deck={d}
        busy={busy}
        task={task}
        host={exportHost}
        save={saveOutput}
        progress={setMessage}
      />
      {hidden && (
        <label>
          <input type="checkbox" checked={include} onChange={(e) => setInclude(e.target.checked)} />
          Include hidden slides in PDF
        </label>
      )}
      {hidden && (
        <small>
          Editable files include hidden slides. PNG exports the current slide, even if hidden.
        </small>
      )}
      {!!fallbacks && (
        <small>
          {fallbacks} slide(s) will use Fade in PowerPoint in place of native-only effects.
        </small>
      )}
      {d.slides.some((s) => s.items.some((o) => o.animation)) ||
      d.master?.some((o) => o.animation) ? (
        <small>
          PPTX and ODP use fade entrances with the same click groups. Keep a native project for the
          original effects.
        </small>
      ) : null}
      <details>
        <summary>ODP compatibility</summary>ODP supports editable text, shapes, tables, PNG/JPEG and
        notes. Slide timing, transitions and advanced styling are omitted. Rotated objects, charts,
        video and audio prevent export.
      </details>
    </div>
  );
}
