import type { RefObject, MutableRefObject } from 'react';
import { saveDeck, type Deck, type Slide } from './model';
import { downloadFile } from '../../lib/storage';
import { exportPptx, exportPdf, pageImage } from './exports';
export default function ExportControls({
  d,
  s,
  busy,
  task,
  saveOutput,
  setMessage,
  exportHost,
  controller,
}: {
  d: Deck;
  s: Slide;
  busy: boolean;
  task: (fn: (signal: AbortSignal) => Promise<void>) => Promise<void>;
  saveOutput: (b: Blob, n: string) => Promise<void>;
  setMessage: (s: string) => void;
  exportHost: RefObject<HTMLDivElement>;
  controller: MutableRefObject<AbortController | undefined>;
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
            const elements = Array.from(
              exportHost.current!.querySelectorAll<HTMLElement>('.slide-stage'),
            );
            await saveOutput(await exportPdf(elements, signal, setMessage), d.name + '.pdf');
          })
        }
      >
        Export PDF
      </button>
      <button
        disabled={busy}
        onClick={() =>
          void task(async (signal) => {
            const element =
              exportHost.current!.querySelectorAll<HTMLElement>('.slide-stage')[
                d.slides.indexOf(s)
              ];
            await saveOutput(await pageImage(element, signal), s.name + '.png');
          })
        }
      >
        Export slide PNG
      </button>
      {busy && <button onClick={() => controller.current?.abort()}>Cancel operation</button>}
    </div>
  );
}
