import { useRef, type PointerEvent } from 'react';
import { clamp, type Mark } from './studioTypes';
import type { Studio } from './useStudio';

function Artwork({ m }: { m: Mark }) {
  if (m.image) return <img alt="" draggable={false} src={m.image} />;
  if (m.kind === 'ink')
    return (
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <polyline
          points={m.points?.map((p) => [p.x * 100, p.y * 100].join(',')).join(' ')}
          fill="none"
          stroke={m.color}
          vectorEffect="non-scaling-stroke"
          strokeWidth="2"
        />
      </svg>
    );
  if (m.kind === 'arrow' || m.kind === 'line')
    return (
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <path
          d={m.kind === 'arrow' ? 'M0 0 L100 100 L86 98 M100 100 L98 75' : 'M0 0 L100 100'}
          stroke={m.color}
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
          fill="none"
        />
      </svg>
    );
  if (m.kind === 'highlight') return <span style={{ background: m.color, opacity: 0.3 }} />;
  return <>{m.text}</>;
}
export default function MarkLayer({
  studio: s,
  page,
  width,
  busy,
}: {
  studio: Studio;
  page: number;
  width: number;
  busy: boolean;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const drag = useRef<{ mark: Mark; x: number; y: number; resize: boolean }>();
  function start(e: PointerEvent<HTMLButtonElement>, mark: Mark, resize = false) {
    if (busy) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { mark, x: e.clientX, y: e.clientY, resize };
    s.select(mark.id);
    s.show(mark.kind === 'redact' ? 'Redact' : 'Markup');
  }
  function move(e: PointerEvent) {
    const d = drag.current,
      box = layer.current?.getBoundingClientRect();
    if (!d || !box || busy) return;
    const dx = (e.clientX - d.x) / box.width,
      dy = (e.clientY - d.y) / box.height,
      m = d.mark;
    s.change(
      m.id,
      d.resize
        ? { width: clamp(m.width + dx, 0.02, 1 - m.x), height: clamp(m.height + dy, 0.01, 1 - m.y) }
        : { x: clamp(m.x + dx, 0, 1 - m.width), y: clamp(m.y + dy, 0, 1 - m.height) },
    );
  }
  return (
    <div
      ref={layer}
      className="mark-layer"
      onPointerMove={move}
      onLostPointerCapture={() => {
        drag.current = undefined;
      }}
      onPointerUp={() => {
        drag.current = undefined;
      }}
    >
      {s.marks
        .filter((m) => m.page === page)
        .map((m) => (
          <div
            key={m.id}
            className={'mark-box ' + (m.id === s.active ? 'chosen' : '')}
            style={{
              left: m.x * 100 + '%',
              top: m.y * 100 + '%',
              width: m.width * 100 + '%',
              height: m.height * 100 + '%',
            }}
          >
            <button
              type="button"
              aria-label={'Move ' + m.kind}
              disabled={busy}
              onPointerDown={(e) => start(e, m)}
              onClick={() => {
                s.select(m.id);
                s.show(m.kind === 'redact' ? 'Redact' : 'Markup');
              }}
              className={
                'mark-art art-' +
                m.kind +
                (m.kind === 'redact' && (m.text || m.image) ? ' replacement' : '')
              }
              style={{ color: m.color, fontSize: m.fontSize * width }}
            >
              <Artwork m={m} />
            </button>
            {s.active === m.id && (
              <button
                type="button"
                disabled={busy}
                title="Resize"
                aria-label={'Resize ' + m.kind}
                className="mark-handle"
                onPointerDown={(e) => start(e, m, true)}
              >
                ↘
              </button>
            )}
          </div>
        ))}
    </div>
  );
}
