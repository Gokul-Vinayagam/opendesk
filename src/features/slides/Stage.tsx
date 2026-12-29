import { currentRuns } from '../converter/richText';
import { Artwork, TextBuild } from './desk/Artwork';
import { useRef, useState } from 'react';
import Entrance from './Entrance';
import { buildCues } from './animation';
import MediaVisual from './MediaVisual';
import { isMedia } from './media';
import { lazy, Suspense } from 'react';
import { cropStyle } from './crop';
const DataVisual = lazy(() => import('./DataVisual'));
import type { Slide, Item } from './model';
export default function Stage({
  slide,
  selected,
  select,
  update,
  readonly = false,
  locked = [],
  playback,
  miniature = false,
  snap = false,
  action,
  children,
}: {
  slide: Slide;
  selected?: string;
  select?: (id: string) => void;
  update?: (id: string, patch: Partial<Item>) => void;
  readonly?: boolean;
  locked?: string[];
  playback?: number;
  miniature?: boolean;
  snap?: boolean;
  children?: React.ReactNode;
  action?: (o: Item) => void;
}) {
  const [typing, type] = useState('');
  const cues = playback === undefined ? undefined : buildCues(slide);
  const host = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; x: number; y: number; px: number; py: number }>();
  const [offset, setOffset] = useState<{ id: string; x: number; y: number }>();
  return (
    <div
      ref={host}
      className="slide-stage"
      style={{ background: slide.background }}
      onClick={(e) => {
        if (e.target === e.currentTarget) select?.('');
      }}
      aria-label={slide.name}
    >
      {slide.items.map((o) => {
        const cue = cues?.get(o.id);
        const active = playback === undefined || !cue || cue.step <= playback;
        const style: React.CSSProperties = {
          left: (offset?.id === o.id ? offset.x : o.x) / 12.8 + '%',
          top: (offset?.id === o.id ? offset.y : o.y) / 7.2 + '%',
          width: o.width / 12.8 + '%',
          height: o.height / 7.2 + '%',
          background: 'transparent',
          visibility: !active ? 'hidden' : undefined,
          color: o.color,
          borderRadius: o.kind === 'ellipse' ? '50%' : 0,
          fontSize: `${o.fontSize / 12.8}cqw`,
          fontFamily: o.face ? '"' + o.face + '", Arial, sans-serif' : undefined,
          fontWeight: o.bold ? 700 : 400,
          fontStyle: o.italic ? 'italic' : 'normal',
          textAlign: o.align,
          lineHeight: o.leading,
          letterSpacing: o.tracking ? o.tracking / 12.8 + 'cqw' : undefined,
          textDecoration: currentRuns(o)
            ? undefined
            : [o.underline ? 'underline' : '', o.strike ? 'line-through' : ''].join(' ').trim() ||
              undefined,
          textShadow: o.shadow ? '0.04em 0.05em 0.06em #18203066' : undefined,
          transform: `rotate(${o.rotation}deg) scale(${o.flipH ? -1 : 1},${o.flipV ? -1 : 1})`,
        };
        if (typing === o.id && selected === o.id && update && !readonly && !locked.includes(o.id))
          return (
            <textarea
              className="slide-inline"
              key={o.id + '-edit'}
              autoFocus
              aria-label="Edit slide text"
              maxLength={32767}
              style={{ ...style, background: o.transparent ? 'transparent' : o.fill }}
              value={o.text}
              onChange={(e) => update(o.id, { text: e.target.value })}
              onBlur={() => type('')}
              onKeyDown={(e) => {
                if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
                  e.preventDefault();
                  type('');
                }
              }}
            />
          );
        const linked = action && (o.link || o.jump);
        const Frame = miniature || (isMedia(o) && playback !== undefined) ? 'div' : 'button';
        return (
          <Frame
            key={o.id}
            disabled={
              Frame === 'button' ? !linked && (readonly || locked.includes(o.id)) : undefined
            }
            role={Frame === 'div' ? 'group' : undefined}
            className={'slide-object ' + (selected === o.id ? 'selected' : '')}
            aria-label={o.kind + ': ' + (o.text || 'object')}
            style={style}
            title={
              update && o.kind === 'text' ? 'Double-click or press Enter to edit text' : undefined
            }
            onDoubleClick={() => {
              if (update && !readonly && o.kind === 'text') type(o.id);
            }}
            onClick={(e) => {
              if (linked) {
                e.stopPropagation();
                action?.(o);
              } else select?.(o.id);
            }}
            onPointerDown={(e) => {
              if (readonly || locked.includes(o.id)) return;
              select?.(o.id);
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { id: o.id, x: o.x, y: o.y, px: e.clientX, py: e.clientY };
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d || d.id !== o.id) return;
              const scale = 1280 / (host.current?.clientWidth || 1280);
              setOffset({
                id: o.id,
                x: Math.max(0, Math.min(1280 - o.width, d.x + (e.clientX - d.px) * scale)),
                y: Math.max(0, Math.min(720 - o.height, d.y + (e.clientY - d.py) * scale)),
              });
            }}
            onPointerUp={() => {
              if (offset?.id === o.id)
                update?.(o.id, {
                  x: Math.min(
                    1280 - o.width,
                    snap ? Math.round(offset.x / 20) * 20 : Math.round(offset.x),
                  ),
                  y: Math.min(
                    720 - o.height,
                    snap ? Math.round(offset.y / 20) * 20 : Math.round(offset.y),
                  ),
                });
              drag.current = undefined;
              setOffset(undefined);
            }}
            onPointerCancel={() => {
              drag.current = undefined;
              setOffset(undefined);
            }}
            onKeyDown={(e) => {
              if (readonly || locked.includes(o.id)) return;
              if (update && o.kind === 'text' && e.key === 'Enter') {
                e.preventDefault();
                select?.(o.id);
                type(o.id);
                return;
              }
              const move: Record<string, [number, number]> = {
                ArrowLeft: [-1, 0],
                ArrowRight: [1, 0],
                ArrowUp: [0, -1],
                ArrowDown: [0, 1],
              };
              const m = move[e.key];
              if (m) {
                e.preventDefault();
                update?.(o.id, {
                  x: Math.max(0, Math.min(1280 - o.width, o.x + m[0] * (e.shiftKey ? 10 : 1))),
                  y: Math.max(0, Math.min(720 - o.height, o.y + m[1] * (e.shiftKey ? 10 : 1))),
                });
              }
            }}
          >
            <Entrance object={o} start={active ? cue?.start : undefined}>
              {o.shape ? (
                <Artwork object={o} />
              ) : o.kind === 'text' && o.reveal && active && cue && o.animation ? (
                <TextBuild o={o} start={cue.start} />
              ) : isMedia(o) ? (
                <MediaVisual object={o} playing={playback !== undefined} />
              ) : o.kind === 'table' || o.kind === 'chart' ? (
                <Suspense fallback={<span role="status">Loading data…</span>}>
                  <DataVisual object={o} />
                </Suspense>
              ) : o.kind === 'image' ? (
                <img
                  style={cropStyle(o.crop)}
                  src={o.src}
                  alt={o.text || 'Slide image'}
                  draggable={false}
                />
              ) : (
                (currentRuns(o)?.map((run, i) => (
                  <span
                    key={i}
                    style={{
                      color: run.color,
                      letterSpacing: run.spacing ? run.spacing / 9.6 + 'cqw' : undefined,
                      backgroundColor: run.highlight,
                      verticalAlign: run.baseline ? run.baseline + '%' : undefined,
                      fontFamily: run.face ? '"' + run.face + '", Arial, sans-serif' : undefined,
                      textDecoration:
                        [
                          (run.underline ?? o.underline) ? 'underline' : '',
                          (run.strike ?? o.strike) ? 'line-through' : '',
                        ]
                          .join(' ')
                          .trim() || undefined,
                      fontWeight: run.bold === undefined ? undefined : run.bold ? 700 : 400,
                      fontStyle:
                        run.italic === undefined ? undefined : run.italic ? 'italic' : 'normal',
                      fontSize: run.size ? run.size / 12.8 + 'cqw' : undefined,
                    }}
                  >
                    {run.text}
                  </span>
                )) ?? o.text)
              )}
            </Entrance>
          </Frame>
        );
      })}
      {children}
    </div>
  );
}
