import { useKeys } from './desk/keys';
import { usePlayback, type Playback } from './desk/playback';
import Transcripts from './Transcripts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { playTransition } from './transitions';
import { useShow } from './useShow';
import InkCanvas from './InkCanvas';
import InkExitDialog from './InkExitDialog';
import { useInk } from './useInk';
import { strokesFor } from './ink';
import Stage from './Stage';
import type { Deck } from './model';
export default function Presenter({
  deck,
  exit,
  start = 0,
  ...options
}: Playback & {
  deck: Deck;
  start?: number;
  exit: () => void;
}) {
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
  const [seconds, setSeconds] = useState(0),
    [notes, setNotes] = useState(!!options.notes),
    [laser, setLaser] = useState(false),
    [point, setPoint] = useState({ x: 0, y: 0 });
  const {
    position,
    step,
    index,
    current,
    order,
    next,
    previous,
    canAdvance,
    paused,
    setPaused,
    setMediaPlaying,
    jump,
  } = useShow(deck, start, confirmExit || ink.saving || mode !== 'off' || notes || transcripts);
  const host = useRef<HTMLDialogElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const { action, msg, finish } = usePlayback(
    options,
    current,
    step,
    order,
    deck.slides.map((s) => s.id),
    jump,
    page,
  );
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
  useKeys(host, previous, next, safeExit);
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
        onPlayCapture={() => setMediaPlaying(true)}
        onPauseCapture={(e) =>
          setMediaPlaying(
            Array.from(e.currentTarget.querySelectorAll<HTMLMediaElement>('video,audio')).some(
              (m) => !m.paused && !m.ended,
            ),
          )
        }
        className="slide-present-page"
        onClick={(e) => {
          if (
            !current.noClick &&
            mode === 'off' &&
            !(e.target as HTMLElement).closest('video,audio,button:not(:disabled)')
          )
            next();
        }}
        onPointerMove={(e) => setPoint({ x: e.clientX, y: e.clientY })}
      >
        <Stage slide={current} readonly playback={step} action={action} />
        <InkCanvas
          strokes={strokesFor(ink.ink, current.id)}
          change={(strokes) => ink.change(current.id, strokes)}
          mode={mode}
          color={penColor}
          width={penWidth}
        />
      </div>
      {msg && <p role="status">{msg}</p>}
      {laser && <span className="slide-laser" style={{ left: point.x, top: point.y }} />}
      <div className="slide-tools">
        {options.countdown && (
          <b aria-live="off">
            {seconds >= options.countdown ? 'Time’s up' : options.countdown - seconds + ' s left'}
          </b>
        )}
        {options.rehearse && (
          <button
            onClick={() => {
              finish();
              safeExit();
            }}
          >
            Save step timings
          </button>
        )}
        <button onClick={previous} disabled={!position}>
          Previous
        </button>
        <span role="status">
          Slide {position + 1} / {order.length} · {Math.floor(seconds / 60)}:
          {String(seconds % 60).padStart(2, '0')}
        </span>
        <button onClick={next} disabled={!canAdvance}>
          Next
        </button>
        {order.length > 1 && (
          <select
            aria-label="Jump to slide"
            value={position}
            onChange={(e) => jump(Number(e.target.value))}
          >
            {order.map((i, j) => (
              <option key={i} value={j}>
                {i + 1}. {deck.slides[i].name}
              </option>
            ))}
          </select>
        )}
        {current.advance && (
          <button aria-pressed={paused} onClick={() => setPaused(!paused)}>
            {paused ? 'Resume timing' : 'Pause timing'}
          </button>
        )}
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
      {transcripts && <Transcripts current={current} />}
      {confirmExit && <InkExitDialog cancel={() => setConfirmExit(false)} discard={exit} />}
      {notes && <p className="slide-notes">{deck.slides[index].notes || 'No speaker notes.'}</p>}
    </dialog>
  );
}
