import { useEffect, useRef, useState } from 'react';
import { visibleSlide } from './master';
import Stage from './Stage';
import type { Deck } from './model';
export default function Presenter({ deck, exit }: { deck: Deck; exit: () => void }) {
  const [index, setIndex] = useState(0),
    [seconds, setSeconds] = useState(0),
    [notes, setNotes] = useState(false),
    [laser, setLaser] = useState(false),
    [point, setPoint] = useState({ x: 0, y: 0 });
  const host = useRef<HTMLDialogElement>(null);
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
      if (['ArrowRight', ' ', 'PageDown'].includes(e.key)) {
        e.preventDefault();
        setIndex((i) => Math.min(deck.slides.length - 1, i + 1));
      }
      if (['ArrowLeft', 'PageUp'].includes(e.key)) {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      }
      if (e.key === 'Escape') exit();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [deck.slides.length, exit]);
  return (
    <dialog
      onCancel={(e) => {
        e.preventDefault();
        exit();
      }}
      ref={host}
      className="slide-presenter"
      role="dialog"
      aria-label="Presentation"
      aria-modal="true"
    >
      <div
        key={index}
        className={'slide-present-page transition-' + deck.slides[index].transition}
        onPointerMove={(e) => setPoint({ x: e.clientX, y: e.clientY })}
      >
        <Stage slide={visibleSlide(deck, deck.slides[index])} readonly />
      </div>
      {laser && <span className="slide-laser" style={{ left: point.x, top: point.y }} />}
      <div className="slide-tools">
        <button onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={!index}>
          Previous
        </button>
        <span role="status">
          Slide {index + 1} / {deck.slides.length} · {Math.floor(seconds / 60)}:
          {String(seconds % 60).padStart(2, '0')}
        </span>
        <button
          onClick={() => setIndex((i) => Math.min(deck.slides.length - 1, i + 1))}
          disabled={index === deck.slides.length - 1}
        >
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
        <button autoFocus onClick={exit}>
          Exit presentation
        </button>
      </div>
      {notes && <p className="slide-notes">{deck.slides[index].notes || 'No speaker notes.'}</p>}
    </dialog>
  );
}
