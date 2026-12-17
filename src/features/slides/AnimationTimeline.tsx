import { useState } from 'react';
import { animationSequence, reorderAnimation } from './animation';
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
  const sequence = animationSequence(slide),
    end = Math.max(1, ...sequence.map((o) => o.animation!.delay + o.animation!.duration));
  return (
    <details className="slide-timeline">
      <summary>Animation timeline ({sequence.length})</summary>
      <p>
        Order is independent of object stacking. Bars show delay and duration from each object's
        trigger. Automatic objects start when the slide opens; click objects wait for Next.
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
                {o.animation!.trigger === 'auto'
                  ? 'Slide opens'
                  : 'Click ' +
                    sequence.slice(0, i + 1).filter((v) => v.animation!.trigger === 'click').length}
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
              aria-label={`Delay ${o.animation!.delay} seconds, duration ${o.animation!.duration} seconds`}
            >
              <span
                style={{
                  marginLeft: (o.animation!.delay / end) * 100 + '%',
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
      {preview && <Presenter deck={{ ...deck, slides: [slide] }} exit={() => setPreview(false)} />}
    </details>
  );
}
