import { useState } from 'react';
import { sequence } from './sequenceTools';
import type { Deck, Slide } from './model';
export default function BuildSequence({
  slide,
  change,
}: {
  slide: Slide;
  change: (fn: (d: Deck) => Deck) => void;
}) {
  const [all, apply] = useState(false);
  return (
    <>
      <label>
        <input type="checkbox" checked={all} onChange={(e) => apply(e.target.checked)} />
        Apply sequence to all slides
      </label>
      <label>
        Sequence objects
        <select
          disabled={!all && !slide.items.length}
          value=""
          onChange={(e) => {
            const mode = e.currentTarget.value;
            if (
              (all || slide.items.some((o) => o.animation)) &&
              !confirm(
                all
                  ? 'Replace animation sequences throughout this deck?'
                  : 'Replace existing animations on this slide?',
              )
            )
              return;
            change((d) => ({
              ...d,
              slides: d.slides.map((s) => (all || s.id === slide.id ? sequence(s, mode) : s)),
            }));
          }}
        >
          <option value="" disabled>
            Choose sequence…
          </option>
          <option value="gentle">Gentle fade</option>
          <option value="auto">Automatic sequence</option>
          <option value="manual">One per click</option>
          <option value="horizontal">Left to right</option>
          <option value="reverse">Bottom to top</option>
          <option value="center">Center outward</option>
          <option value="together">Start together</option>
          <option value="clear">Remove all effects</option>
        </select>
      </label>
    </>
  );
}
