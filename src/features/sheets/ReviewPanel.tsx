import { useState } from 'react';
import { addresses, type Sheet } from './model';
import { setCells } from './operations';
export default function ReviewPanel({
  sheet,
  functions,
  selection,
  select,
  update,
  act,
}: {
  sheet: Sheet;
  functions: string[];
  selection: string;
  select: (ref: string) => void;
  update: (fn: (s: Sheet) => Sheet) => void;
  act: (fn: () => void) => void;
}) {
  const [find, setFind] = useState(''),
    [replacement, setReplacement] = useState(''),
    [search, setSearch] = useState('');
  return (
    <div className="sheets-panel">
      <section>
        <h3>Find and replace</h3>
        <label>
          Find text
          <input value={find} onChange={(e) => setFind(e.target.value)} />
        </label>
        <label>
          Replace with
          <input value={replacement} onChange={(e) => setReplacement(e.target.value)} />
        </label>
        <button
          onClick={() =>
            act(() => {
              const matches = Object.entries(sheet.cells).filter(
                ([, c]) => find && c.input.includes(find),
              );
              if (!matches.length) throw new Error('No matching cells.');
              const index = matches.findIndex(([k]) => k === selection);
              select(matches[(index + 1) % matches.length][0]);
            })
          }
        >
          Find next
        </button>
        <button
          onClick={() =>
            act(() => {
              if (!find) throw new Error('Enter text to find.');
              const changes = Object.fromEntries(
                addresses(selection)
                  .filter((k) => sheet.cells[k]?.input.includes(find))
                  .map((k) => [k, sheet.cells[k].input.replaceAll(find, replacement)]),
              );
              update((s) => setCells(s, changes));
            })
          }
        >
          Replace in selection
        </button>
      </section>
      <section>
        <h3>Formula library</h3>
        <p>
          {functions.length} registered functions. Use =SUM(A1:A10), =IF(B2&gt;0,"Yes","No"), or a
          named range. External data functions are blocked. Array results show #SPILL!; dynamic
          spill ranges are not supported.
        </p>
        <label>
          Find function
          <input value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <div className="formula-list">
          {functions
            .filter((n) => n.includes(search.toUpperCase()))
            .map((n) => (
              <code key={n}>{n}</code>
            ))}
        </div>
        <p>
          Ctrl/Cmd+C/V/X: copy, paste, cut. Arrow keys: move. Shift+arrows: extend selection. F2 or
          typing: edit. Ctrl/Cmd+Z/Y: undo/redo. Ctrl/Cmd+S: save.
        </p>
      </section>
    </div>
  );
}
