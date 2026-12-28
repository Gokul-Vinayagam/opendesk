import { lazy, Suspense, useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { useDesk } from './context';
import { Build } from './Build';
import { Palette, Gallery } from './Bar';
import { TextTools } from './TextTools';
import { Comments, Format } from './Review';
import { Print, Inspect } from './Print';
import { Output } from './Output';
import { Shows } from './Shows';
const Shared = lazy(() => import('./Shared').then((m) => ({ default: m.Shared })));
function Content() {
  const { panel: p } = useDesk();
  if (['Unify fonts', 'Arrange', 'Link and action'].includes(p)) return <Format />;
  if (p === 'Find a tool') return <Palette />;
  if (p === 'Theme gallery') return <Gallery />;
  if (['Print handouts', 'Notes master', 'Handout master'].includes(p)) return <Print />;
  if (['Custom show', 'Countdown'].includes(p)) return <Shows />;
  if (['New comment', 'Comments'].includes(p)) return <Comments />;
  if (['Deck check', 'Side by side', 'Developer tools'].includes(p)) return <Inspect />;
  if (['Export pictures', 'Conversion', 'Picture deck', 'Share', 'Image to text'].includes(p))
    return <Output />;
  if (['Refine text', 'Automation', 'Text studio', 'Spell check'].includes(p)) return <TextTools />;
  if (
    [
      'Parallel translation',
      'Equation',
      'Diagram',
      'Icons',
      'Display text',
      'Screenshot OCR',
      'Screenshot',
      'Local writing',
      'Screen recorder',
      'Read aloud',
      'Attachments',
      'Draw',
    ].includes(p)
  )
    return <Shared />;
  return <Build />;
}
export default function Panel({
  message,
  error,
  cancel,
}: {
  message: string;
  error: string;
  cancel: () => void;
}) {
  const { panel, close, busy } = useDesk();
  const el = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (panel) el.current?.showModal();
  }, [panel]);
  if (!panel) return null;
  return (
    <dialog
      key={panel}
      className="sd-panel"
      aria-labelledby="sd-title"
      ref={el}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
        else cancel();
      }}
    >
      <header>
        <h2 id="sd-title">{panel}</h2>
        <button disabled={busy} aria-label="Close tool" title="Close" onClick={close}>
          <X size={19} />
        </button>
      </header>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {busy && <button onClick={cancel}>Cancel operation</button>}
      <fieldset disabled={busy}>
        <Suspense fallback={<p role="status">Opening tools…</p>}>
          <Content />
        </Suspense>
      </fieldset>
    </dialog>
  );
}
