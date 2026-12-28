import BuildSequence from './BuildSequence';
import { useState } from 'react';
import { arrangeSlide } from './AutoGrid';
import { themes, applyTheme } from './templates';
import { promoteToMaster } from './master';
import MasterEditor from './MasterEditor';
import type { Deck, Slide } from './model';
export default function DeckDesign({
  d,
  s,
  selected,
  change,
}: {
  d: Deck;
  s: Slide;
  selected: string;
  change: (fn: (d: Deck) => Deck) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="slide-tools">
        <label>
          Apply document theme
          <select
            defaultValue=""
            onChange={(e) => change((d) => applyTheme(d, e.target.value as keyof typeof themes))}
          >
            <option value="" disabled>
              Choose a theme
            </option>
            {Object.keys(themes).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        {s.items.length >= 2 && s.items.length <= 12 && (
          <label>
            Arrange all objects
            <select
              value=""
              onChange={(e) => {
                const n = Number(e.target.value);
                change((d) => ({
                  ...d,
                  slides: d.slides.map((v) => (v.id === s.id ? arrangeSlide(v, n) : v)),
                }));
              }}
            >
              <option value="" disabled>
                Grid · reset rotations
              </option>
              {[1, 2, 3, 4]
                .filter((n) => n <= s.items.length && Math.ceil(s.items.length / n) <= 7)
                .map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? 'column' : 'columns'}
                  </option>
                ))}
            </select>
          </label>
        )}
        <BuildSequence slide={s} change={change} />
        <button className="deck-master-btn" onClick={() => setOpen(true)}>
          Edit presentation master
        </button>
        <button
          disabled={!s.items.some((o) => o.id === selected) || (d.master?.length ?? 0) >= 100}
          onClick={() => change((d) => promoteToMaster(d, s.id, selected))}
        >
          Make master object
        </button>
        <label>
          <input
            type="checkbox"
            checked={s.hideMaster ?? false}
            onChange={(e) =>
              change((d) => ({
                ...d,
                slides: d.slides.map((v) =>
                  v.id === s.id ? { ...v, hideMaster: e.target.checked } : v,
                ),
              }))
            }
          />
          Hide master on this slide
        </label>
      </div>
      {open && <MasterEditor deck={d} change={change} close={() => setOpen(false)} />}
    </>
  );
}
