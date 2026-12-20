import SlideSorter from './SlideSorter';
import type { Deck, Slide } from './model';
import { showOrder } from './show';
export default function ShowSettings({
  d,
  s,
  change,
  start,
}: {
  d: Deck;
  s: Slide;
  change: (fn: (d: Deck) => Deck) => boolean;
  start: () => void;
}) {
  const patch = (settings: Partial<Slide>, all = false) =>
    change((d) => ({
      ...d,
      slides: d.slides.map((page) => (all || s.id === page.id ? { ...page, ...settings } : page)),
    }));
  const count = showOrder(d).length;
  return (
    <div className="slide-tools show-settings">
      <SlideSorter deck={d} current={s} change={change} />
      <button disabled={s.hidden} onClick={start}>
        Present from here
      </button>
      <label>
        <input
          type="checkbox"
          checked={s.hidden ?? false}
          onChange={(e) => patch({ hidden: e.target.checked })}
        />
        Hide slide from show
      </label>
      <label>
        <input
          type="checkbox"
          checked={!!s.advance}
          onChange={(e) => patch({ advance: e.target.checked ? 5 : undefined })}
        />
        Auto-advance
      </label>
      {s.advance !== undefined && (
        <label>
          Seconds per step
          <input
            key={s.id + '-' + s.advance}
            type="number"
            min={1}
            max={3600}
            step="any"
            defaultValue={s.advance}
            onBlur={(e) => {
              if (e.currentTarget.valueAsNumber >= 1 && e.currentTarget.valueAsNumber <= 3600)
                patch({ advance: e.currentTarget.valueAsNumber });
              else e.currentTarget.value = String(s.advance);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
        </label>
      )}
      <button onClick={() => patch({ advance: s.advance }, true)}>Apply timing to all</button>
      <label>
        <input
          type="checkbox"
          checked={!!d.loop}
          onChange={(e) => change((d) => ({ ...d, loop: e.target.checked }))}
        />
        Loop show
      </label>
      <p role="status">
        {count} of {d.slides.length} slides in show{!count ? ' · Unhide a slide to present.' : ''}
      </p>
      {s.advance !== undefined && (
        <small>
          Each timed step waits for its entrance effects. Drawing, notes, background tabs and
          playing media suspend the timer.
        </small>
      )}
    </div>
  );
}
