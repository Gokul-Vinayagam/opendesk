import { useEffect, useRef, useState } from 'react';
import { drawInk, hitsStroke, type Point, type Stroke } from './ink';
export default function InkCanvas({
  strokes,
  change,
  mode,
  color,
  width,
}: {
  strokes: Stroke[];
  change: (s: Stroke[]) => void;
  mode: 'off' | 'pen' | 'erase';
  color: string;
  width: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    draft = useRef<Stroke>();
  const [cursor, setCursor] = useState<Point>({ x: 640, y: 360 });
  const paint = () => {
    const ctx = canvas.current?.getContext('2d');
    if (ctx) drawInk(ctx, [...strokes, ...(draft.current ? [draft.current] : [])]);
  };
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (ctx) drawInk(ctx, strokes);
  }, [strokes]);
  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1280, ((e.clientX - r.left) * 1280) / r.width)),
      y: Math.max(0, Math.min(720, ((e.clientY - r.top) * 720) / r.height)),
    };
  };
  const start = (p: Point) => {
    if (mode === 'erase') change(strokes.filter((s) => !hitsStroke(s, p)));
    else {
      draft.current = { color, width, points: [p] };
      paint();
    }
  };
  const end = () => {
    if (draft.current) {
      const s = draft.current;
      draft.current = undefined;
      change([...strokes, s]);
      paint();
    }
  };
  return (
    <>
      <canvas
        ref={canvas}
        width={1280}
        height={720}
        className={'slide-ink ' + (mode === 'off' ? 'passive' : '')}
        data-ink-canvas
        aria-label="Presentation ink canvas"
        role="application"
        tabIndex={mode === 'off' ? -1 : 0}
        aria-describedby="ink-help"
        onPointerDown={(e) => {
          if (mode === 'off') return;
          e.preventDefault();
          e.currentTarget.focus();
          e.currentTarget.setPointerCapture(e.pointerId);
          start(point(e));
        }}
        onPointerMove={(e) => {
          const p = point(e);
          setCursor(p);
          if (mode === 'erase' && e.buttons) {
            const next = strokes.filter((s) => !hitsStroke(s, p));
            if (next.length !== strokes.length) change(next);
          }
          if (draft.current && draft.current.points.length < 2000) {
            draft.current.points.push(p);
            paint();
          }
        }}
        onPointerUp={end}
        onPointerCancel={() => {
          draft.current = undefined;
          paint();
        }}
        onKeyDown={(e) => {
          if (mode === 'off') return;
          e.stopPropagation();
          const moves: Record<string, Point> = {
            ArrowLeft: { x: -1, y: 0 },
            ArrowRight: { x: 1, y: 0 },
            ArrowUp: { x: 0, y: -1 },
            ArrowDown: { x: 0, y: 1 },
          };
          const delta = moves[e.key];
          if (delta) {
            e.preventDefault();
            const n = e.shiftKey ? 50 : 10,
              p = {
                x: Math.max(0, Math.min(1280, cursor.x + delta.x * n)),
                y: Math.max(0, Math.min(720, cursor.y + delta.y * n)),
              };
            setCursor(p);
            if (draft.current && draft.current.points.length < 2000) {
              draft.current.points.push(p);
              paint();
            }
          }
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (draft.current) end();
            else start(cursor);
          }
          if (e.key === 'Escape') {
            draft.current = undefined;
            paint();
          }
        }}
      />
      {mode !== 'off' && (
        <span
          className="slide-ink-cursor"
          aria-hidden="true"
          style={{ left: cursor.x / 12.8 + '%', top: cursor.y / 7.2 + '%' }}
        />
      )}
    </>
  );
}
