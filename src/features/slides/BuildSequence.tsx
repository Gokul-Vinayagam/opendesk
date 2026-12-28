import { sequence } from './sequenceTools';
import type { Deck, Slide } from './model';
export default function BuildSequence({
  slide,
  change,
}: {
  slide: Slide;
  change: (fn: (d: Deck) => Deck) => void;
}) {
  return (
    <label>
      Sequence objects
      <select
        disabled={!slide.items.length}
        value=""
        onChange={(e) => {
          const mode = e.currentTarget.value;
          if (
            slide.items.some((o) => o.animation) &&
            !confirm('Replace existing animations on this slide?')
          )
            return;
          change((d) => ({
            ...d,
            slides: d.slides.map((s) => (s.id === slide.id ? sequence(s, mode) : s)),
          }));
        }}
      >
        <option value="" disabled>
          Top to bottom…
        </option>
        <option value="gentle">Gentle fade</option>
        <option value="auto">Automatic sequence</option>
        <option value="manual">One per click</option>
        <option value="clear">Remove all effects</option>
      </select>
    </label>
  );
}
