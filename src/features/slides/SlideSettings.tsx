import { useRef } from 'react';
import { Play } from 'lucide-react';
import { transitions, playTransition, type Transition } from './transitions';
import type { Slide } from './model';
export default function SlideSettings({
  s,
  edit,
  apply,
}: {
  s: Slide;
  edit: (fn: (s: Slide) => Slide) => void;
  apply: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const preview = (name: Transition) => {
    const stage = host.current
      ?.closest('.slides-editor')
      ?.querySelector<HTMLElement>('.slide-workspace .slide-stage');
    if (stage) {
      stage.getAnimations().forEach((a) => a.cancel());
      playTransition(stage, name, s.duration);
    }
  };
  return (
    <div ref={host} className="slide-tools slide-settings">
      <label>
        Slide name
        <input value={s.name} onChange={(e) => edit((s) => ({ ...s, name: e.target.value }))} />
      </label>
      <label>
        Background
        <input
          type="color"
          value={s.background}
          onChange={(e) => edit((s) => ({ ...s, background: e.target.value }))}
        />
      </label>
      <label>
        Transition
        <select
          aria-label="Transition"
          value={s.transition}
          onChange={(e) => {
            const transition = e.target.value as Transition;
            edit((s) => ({ ...s, transition }));
            preview(transition);
          }}
        >
          {transitions.map((t) => (
            <option value={t} key={t}>
              {t === 'push' ? 'Push left' : t[0].toUpperCase() + t.slice(1)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Duration · {s.duration ?? 0.4}s
        <input
          type="range"
          aria-label="Transition duration"
          disabled={s.transition === 'none'}
          min=".1"
          max="3"
          step=".1"
          value={s.duration ?? 0.4}
          onChange={(e) => edit((s) => ({ ...s, duration: Number(e.target.value) }))}
        />
      </label>
      <button disabled={s.transition === 'none'} onClick={() => preview(s.transition)}>
        <Play size={16} />
        Preview
      </button>
      <button onClick={apply}>Apply transition to all</button>
    </div>
  );
}
