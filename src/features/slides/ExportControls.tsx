import type { RefObject } from 'react';
import { saveDeck, type Deck, type Slide } from './model';
import { downloadFile } from '../../lib/storage';
import { exportPptx, exportPdf, exportImage } from './exports';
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
  return (
    <div className="slide-tools">
      <button
        disabled={busy}
        onClick={() =>
          void task(async (signal) => {
            const bytes = await exportPptx(d, signal);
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
        disabled={busy}
        onClick={() =>
          void task(async (signal) => {
            await saveOutput(
              await exportPdf(exportHost.current!, d, signal, setMessage),
              d.name + '.pdf',
            );
          })
        }
      >
        Export PDF
      </button>
      <button
        disabled={busy}
        onClick={() =>
          void task(async (signal) => {
            await saveOutput(await exportImage(exportHost.current!, d, s, signal), s.name + '.png');
          })
        }
      >
        Export slide PNG
      </button>
    </div>
  );
}
