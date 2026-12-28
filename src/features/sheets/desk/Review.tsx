import { useState } from 'react';
import { useStudio } from './studio';
import { addresses, rangeOf } from '../model';
import { changeCells } from '../operations';
import { literal } from './data';
import { safeLink } from './properties';
import ReviewPanel from '../ReviewPanel';
export default function Review() {
  const { e, b, s, k, c, r, v, panel, cell, change, put, open, patch } = useStudio();
  const [text, set] = useState(panel === 'Spelling' ? c.input : (c.link ?? ''));
  const notes = Object.entries(s.cells).filter(([, c]) => c.comment);
  const next = (dir: number) => {
    const i = notes.findIndex(([key]) => key === k);
    e.select(
      notes[
        i < 0 ? (dir === 1 ? 0 : notes.length - 1) : (i + dir + notes.length) % notes.length
      ][0],
    );
  };
  if (panel === 'Comments')
    return (
      <>
        <label>
          Note on {k}
          <textarea
            maxLength={32767}
            disabled={s.protected}
            value={c.comment ?? ''}
            onChange={(v) => cell({ comment: v.target.value })}
          />
        </label>
        <div className="sh-cloud">
          <button disabled={!c.comment || s.protected} onClick={() => cell({ comment: undefined })}>
            Delete comment
          </button>
          <button disabled={!notes.length} onClick={() => next(-1)}>
            Previous
          </button>
          <button disabled={!notes.length} onClick={() => next(1)}>
            Next
          </button>
          <button
            onClick={() => {
              e.select('A1');
              patch({ comments: true });
            }}
          >
            Reset
          </button>
        </div>
        {notes.slice(0, 100).map(([key, c]) => (
          <button key={key} onClick={() => e.select(key)}>
            {key} · {c.comment}
          </button>
        ))}
      </>
    );
  if (panel === 'Edit ranges')
    return (
      <>
        <p>
          Unlock cells before turning on sheet protection. Unlocked cells accept values while
          formatting stays protected.
        </p>
        {[true, false].map((unlocked) => (
          <button
            key={String(unlocked)}
            disabled={s.protected}
            onClick={() => change((t) => changeCells(t, addresses(r), (c) => ({ ...c, unlocked })))}
          >
            {unlocked ? 'Allow edits in ' : 'Lock '}
            {r}
          </button>
        ))}
        <small>
          {k} is {c.unlocked ? 'unlocked' : 'locked'}.
        </small>
        <button onClick={() => open('Protection')}>Protection</button>
      </>
    );
  if (panel === 'Protection')
    return (
      <>
        <p>
          Sheet protection limits editing. Workbook protection prevents adding, deleting or renaming
          sheets. These controls prevent accidental changes and do not encrypt your files.
        </p>
        <button
          onClick={() =>
            e.act(() =>
              e.change((b) => ({
                ...b,
                sheets: b.sheets.map((t) =>
                  t.id === s.id ? { ...t, protected: !t.protected } : t,
                ),
              })),
            )
          }
        >
          {s.protected ? 'Unprotect' : 'Protect'} sheet
        </button>
        <button
          onClick={() =>
            e.act(() => e.change((b) => ({ ...b, structureLocked: !b.structureLocked })))
          }
        >
          {b.structureLocked ? 'Unprotect' : 'Protect'} workbook
        </button>
      </>
    );
  if (panel === 'Link' || panel === 'Edit links')
    return (
      <>
        <label>
          Web address for {k}
          <input value={text} placeholder="https://" onChange={(v) => set(v.target.value)} />
        </label>
        <button disabled={!safeLink(text)} onClick={() => cell({ link: text })}>
          Apply link
        </button>
        <button
          disabled={!c.link}
          onClick={() => {
            cell({ link: undefined });
            set('');
          }}
        >
          Remove link
        </button>
        {Object.entries(s.cells)
          .filter(([, c]) => c.link)
          .map(([key, c]) => (
            <button
              key={key}
              onClick={() => {
                e.select(key);
                set(c.link!);
              }}
            >
              {key} · {c.link}
            </button>
          ))}
      </>
    );
  if (panel === 'Spelling' || panel === 'Text box')
    return (
      <>
        <p>
          {panel === 'Spelling'
            ? 'Use browser spelling suggestions on the text below.'
            : 'Insert wrapped text into the active cell.'}
        </p>
        <textarea spellCheck value={text} onChange={(v) => set(v.target.value)} />
        <button
          disabled={s.protected}
          onClick={() => {
            put(literal(text));
            if (panel === 'Text box') e.style({ wrap: true, border: true });
          }}
        >
          Apply to {k}
        </button>
      </>
    );
  if (panel === 'Symbol' || panel === 'Shapes')
    return (
      <div className="sh-cloud">
        {Array.from(panel === 'Symbol' ? '₹€£¥©®°±÷×≈≠≤≥∞√πΣαβµΩΔ✓✗' : '●○■□▲△▼◆◇★☆◉➤⬟⬢').map(
          (t) => (
            <button key={t} onClick={() => put(literal(String(v[k] ?? '') + t))}>
              {t}
            </button>
          ),
        )}
      </div>
    );
  if (panel === 'Developer')
    return (
      <>
        <p>
          Inspect the active range and native cell properties. Macros and external code are never
          run.
        </p>
        <pre>
          {JSON.stringify(
            {
              ref: r,
              ...rangeOf(r),
              cell: { ...c, picture: c.picture ? 'Embedded' : undefined },
              value: v[k],
            },
            null,
            2,
          )}
        </pre>
      </>
    );
  return (
    <fieldset disabled={s.protected}>
      <ReviewPanel
        sheet={s}
        functions={e.functions}
        selection={r}
        select={e.select}
        update={e.update}
        act={e.act}
      />
    </fieldset>
  );
}
