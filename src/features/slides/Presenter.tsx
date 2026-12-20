import { useCallback, useEffect, useRef, useState } from 'react';
import { playTransition } from './transitions';
import { clickSteps } from './animation';
import { visibleSlide } from './master';
import InkCanvas from './InkCanvas';
import InkExitDialog from './InkExitDialog';
import { useInk } from './useInk';
import { strokesFor } from './ink';
import Stage from './Stage';
import type { Deck } from './model';
export default function Presenter({ deck, exit }: { deck: Deck; exit: () => void }) {
  const ink = useInk(deck);
  const [mode, setMode] = useState<'off' | 'pen' | 'erase'>('off'),
    [penColor, setPenColor] = useState('#e94444'),
    [penWidth, setPenWidth] = useState(4),
    [transcripts, setTranscripts] = useState(false),
    [confirmExit, setConfirmExit] = useState(false);
  const safeExit = useCallback(() => {
    if (ink.saving) return;
    if (ink.unsaved) setConfirmExit(true);
    else exit();
  }, [exit, ink.saving, ink.unsaved]);
  const [step, setStep] = useState(0);
  const [index, setIndex] = useState(0),
    [seconds, setSeconds] = useState(0),
    [notes, setNotes] = useState(false),
    [laser, setLaser] = useState(false),
    [point, setPoint] = useState({ x: 0, y: 0 });
  const current = visibleSlide(deck, deck.slides[index]),
    steps = clickSteps(current);
  const next = () => {
    if (step < steps) setStep((v) => v + 1);
    else if (index < deck.slides.length - 1) {
      setIndex((i) => Math.min(deck.slides.length - 1, i + 1));
      setStep(0);
    }
  };
  const previous = () => {
    setIndex((i) => Math.max(0, i - 1));
    setStep(0);
  };
  const host = useRef<HTMLDialogElement>(null);
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const effect = playTransition(page.current!, current.transition, current.duration);
    return () => effect?.cancel();
  }, [index, current.transition, current.duration]);
  useEffect(() => {
    host.current?.showModal();
    return () => {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, []);
  useEffect(() => {
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLElement &&
        (e.target.closest('dialog') !== host.current ||
          (e.key === ' ' && e.target.closest('button')))
      )
        return;
      if (
        e.key !== 'Escape' &&
        e.target instanceof HTMLElement &&
        (['AUDIO', 'VIDEO', 'INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) ||
          e.target.hasAttribute('data-ink-canvas'))
      )
        return;
      if (['ArrowRight', ' ', 'PageDown'].includes(e.key)) {
        e.preventDefault();
        if (step < steps) setStep((v) => v + 1);
        else if (index < deck.slides.length - 1) {
          setIndex((i) => Math.min(deck.slides.length - 1, i + 1));
          setStep(0);
        }
      }
      if (['ArrowLeft', 'PageUp'].includes(e.key)) {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
        setStep(0);
      }
      if (e.key === 'Escape') safeExit();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [deck.slides.length, safeExit, index, step, steps]);
  return (
    <dialog
      onCancel={(e) => {
        e.preventDefault();
        safeExit();
      }}
      ref={host}
      className="slide-presenter"
      role="dialog"
      aria-label="Presentation"
      aria-modal="true"
    >
      <div
        key={index}
        ref={page}
        className="slide-present-page"
        onPointerMove={(e) => setPoint({ x: e.clientX, y: e.clientY })}
      >
        <Stage slide={current} readonly playback={step} />
        <InkCanvas
          strokes={strokesFor(ink.ink, current.id)}
          change={(strokes) => ink.change(current.id, strokes)}
          mode={mode}
          color={penColor}
          width={penWidth}
        />
      </div>
      {laser && <span className="slide-laser" style={{ left: point.x, top: point.y }} />}
      <div className="slide-tools">
        <button onClick={previous} disabled={!index}>
          Previous
        </button>
        <span role="status">
          Slide {index + 1} / {deck.slides.length} · {Math.floor(seconds / 60)}:
          {String(seconds % 60).padStart(2, '0')}
        </span>
        <button onClick={next} disabled={index === deck.slides.length - 1 && step >= steps}>
          Next
        </button>
        <button aria-pressed={notes} onClick={() => setNotes(!notes)}>
          Speaker notes
        </button>
        <button aria-pressed={laser} onClick={() => setLaser(!laser)}>
          Laser pointer
        </button>
        <button onClick={() => void host.current?.requestFullscreen().catch(() => {})}>
          Fullscreen
        </button>
        <button autoFocus disabled={ink.saving} onClick={safeExit}>
          Exit presentation
        </button>
      </div>
      <div className="slide-tools">
        <label>
          Ink tool
          <select
            aria-label="Ink tool"
            value={mode}
            onChange={(e) => {
              setMode(e.target.value as typeof mode);
              setLaser(false);
            }}
          >
            <option value="off">Pointer</option>
            <option value="pen">Pen</option>
            <option value="erase">Eraser</option>
          </select>
        </label>
        {mode !== 'off' && (
          <>
            <label>
              Ink color
              <input
                aria-label="Ink color"
                type="color"
                value={penColor}
                onChange={(e) => setPenColor(e.target.value)}
              />
            </label>
            <label>
              Ink width
              <input
                aria-label="Ink width"
                type="range"
                min="2"
                max="24"
                value={penWidth}
                onChange={(e) => setPenWidth(Number(e.target.value))}
              />
            </label>
          </>
        )}
        <button disabled={!ink.canUndo} onClick={ink.undo}>
          Undo ink
        </button>
        <button
          disabled={!strokesFor(ink.ink, current.id).length}
          onClick={() => ink.change(current.id, [])}
        >
          Clear slide ink
        </button>
        <button
          disabled={ink.saving || !Object.values(ink.ink).some((s) => s.length)}
          onClick={() => void ink.save()}
        >
          Save ink as copy
        </button>
        <button aria-pressed={transcripts} onClick={() => setTranscripts(!transcripts)}>
          Media transcripts
        </button>
      </div>
      <p id="ink-help">
        Ink stays on this device. Save a copy to export it. Keyboard: focus the canvas, Enter
        starts/finishes a stroke, arrows draw, Shift moves faster, Escape cancels the stroke.
      </p>
      {ink.error && <p role="alert">{ink.error}</p>}
      {ink.message && <p role="status">{ink.message}</p>}
      {transcripts && (
        <section aria-label="Media transcripts">
          {!current.items.some((o) => o.transcript || o.captions?.length) && (
            <p>No transcript or captions have been added to this slide.</p>
          )}
          {current.items
            .filter((o) => o.transcript || o.captions?.length)
            .map((o) => (
              <div key={o.id}>
                <h3>{o.text}</h3>
                <p style={{ whiteSpace: 'pre-wrap' }}>
                  {o.transcript || o.captions?.map((c) => c.text).join('\n')}
                </p>
              </div>
            ))}
        </section>
      )}
      {confirmExit && <InkExitDialog cancel={() => setConfirmExit(false)} discard={exit} />}
      {notes && <p className="slide-notes">{deck.slides[index].notes || 'No speaker notes.'}</p>}
    </dialog>
  );
}
