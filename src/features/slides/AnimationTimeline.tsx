import { useState } from 'react';
import { buildCues, animationSequence, reorderAnimation } from './animation';
import AnimationProperties from './AnimationProperties';
import Presenter from './Presenter';
import type { Deck, Slide } from './model';
export default function AnimationTimeline({
  deck,
  slide,
  edit,
  select,
}: {
  deck: Deck;
  slide: Slide;
  edit: (fn: (s: Slide) => Slide) => void;
  select: (id: string) => void;
}) {
  const [preview, setPreview] = useState(false);
  const cues = buildCues(slide);
  const sequence = animationSequence(slide),
    end = Math.max(1, ...Array.from(cues.values(), (c) => c.end));
  return (
    <details className="slide-timeline">
      <summary>Animation timeline ({sequence.length})</summary>
      <p>
        Order is independent of object stacking. Bars show delay and duration from each object's
        trigger. With previous shares a start time. After previous waits for the prior effect. Both
        use the same click, plus any delay.
      </p>
      <button disabled={!sequence.length} onClick={() => setPreview(true)}>
        Preview current slide
      </button>
      {!sequence.length && <p>Select an object and choose an animation effect to add it here.</p>}
      <ol>
        {sequence.map((o, i) => (
          <li key={o.id}>
            <div className="slide-tools">
              <button onClick={() => select(o.id)}>{o.text || o.kind}</button>
              <span>
                {cues.get(o.id)!.step ? 'Click ' + cues.get(o.id)!.step : 'Slide opens'} ·{' '}
                {o.animation!.effect} · {Number(cues.get(o.id)!.start.toFixed(2))}s
              </span>
              <button
                aria-label={'Move animation earlier: ' + (o.text || o.kind)}
                disabled={i === 0}
                onClick={() => edit((s) => reorderAnimation(s, o.id, -1))}
              >
                Earlier
              </button>
              <button
                aria-label={'Move animation later: ' + (o.text || o.kind)}
                disabled={i === sequence.length - 1}
                onClick={() => edit((s) => reorderAnimation(s, o.id, 1))}
              >
                Later
              </button>
            </div>
            <div
              className="slide-time-track"
              role="img"
              aria-label={`Start ${cues.get(o.id)!.start} seconds, duration ${o.animation!.duration} seconds`}
            >
              <span
                style={{
                  marginLeft: (cues.get(o.id)!.start / end) * 100 + '%',
                  width: (o.animation!.duration / end) * 100 + '%',
                }}
              />
            </div>
            <details>
              <summary>Edit timing for {o.text || o.kind}</summary>
              <AnimationProperties
                object={o}
                labelPrefix={'Timeline ' + (o.text || o.kind) + ' '}
                update={(patch) =>
                  edit((s) => ({
                    ...s,
                    items: s.items.map((v) => (v.id === o.id ? { ...v, ...patch } : v)),
                  }))
                }
              />
            </details>
          </li>
        ))}
      </ol>
      {preview && (
        <Presenter
          deck={{ ...deck, loop: false, slides: [{ ...slide, hidden: false, advance: undefined }] }}
          exit={() => setPreview(false)}
        />
      )}
    </details>
  );
}
