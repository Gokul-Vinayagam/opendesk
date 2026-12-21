import { useState } from 'react';
import Stage from '../Stage';
import { visibleSlide } from '../master';
import { useDesk } from './context';
export function Print() {
  const { d, panel, change } = useDesk();
  const [style, set] = useState(
    d.printStyle ?? { title: d.name.slice(0, 200), footer: '', count: 2, notes: false },
  );
  const [hidden, include] = useState(false);
  const notes = panel === 'Notes master' || style.notes;
  const count = notes ? 1 : style.count;
  const pages = d.slides.filter((s) => hidden || !s.hidden);
  const [ready, preview] = useState(false);
  return (
    <>
      <div className="sd-line">
        <label>
          Heading
          <input
            maxLength={200}
            value={style.title}
            onChange={(v) => set({ ...style, title: v.target.value })}
          />
        </label>
        <label>
          Footer
          <input
            maxLength={200}
            value={style.footer}
            onChange={(v) => set({ ...style, footer: v.target.value })}
          />
        </label>
        <label>
          Slides per page
          <select
            disabled={notes}
            value={count}
            onChange={(v) => set({ ...style, count: +v.target.value })}
          >
            {[1, 2, 4, 6].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            disabled={panel === 'Notes master'}
            checked={notes}
            onChange={(v) => set({ ...style, notes: v.target.checked })}
          />
          Include speaker notes
        </label>
        <label>
          <input type="checkbox" checked={hidden} onChange={(v) => include(v.target.checked)} />
          Include hidden slides
        </label>
      </div>
      <p>Use portrait paper. Long notes can continue onto another page. Media uses stills.</p>
      <div className="sd-line">
        <button onClick={() => change((d) => ({ ...d, printStyle: { ...style, notes } }))}>
          Save print layout
        </button>
        <button disabled={!pages.length} onClick={() => preview(true)}>
          Preview handout
        </button>
        {ready && (
          <button disabled={!pages.length} onClick={() => window.print()}>
            Print or save PDF
          </button>
        )}
      </div>
      <div className="sd-print">
        {Array.from(
          { length: ready ? Math.ceil(pages.length / count) : Math.min(pages.length, 1) },
          (_, i) => (
            <section key={i}>
              <h3>{style.title}</h3>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: count > 2 ? '1fr 1fr' : '1fr',
                  gap: '12px',
                }}
              >
                {pages.slice(i * count, i * count + count).map((v) => (
                  <div key={v.id}>
                    <Stage slide={visibleSlide(d, v)} miniature readonly />
                    <small>
                      {d.slides.indexOf(v) + 1}. {v.name}
                    </small>
                    {notes && <p style={{ whiteSpace: 'pre-wrap' }}>{v.notes}</p>}
                  </div>
                ))}
              </div>
              <small>
                {style.footer} · Page {i + 1}
              </small>
            </section>
          ),
        )}
      </div>
    </>
  );
}
export function Inspect() {
  const { d, s, panel, go, close } = useDesk();
  const [right, set] = useState(d.slides.find((v) => v.id !== s.id)?.id ?? s.id);
  if (panel === 'Side by side')
    return (
      <>
        <select aria-label="Compare slide" value={right} onChange={(e) => set(e.target.value)}>
          {d.slides.map((p, i) => (
            <option key={p.id} value={p.id}>
              {i + 1}. {p.name}
            </option>
          ))}
        </select>
        <div className="sd-compare">
          {[s, d.slides.find((v) => v.id === right)!].map((p, i) => (
            <article key={i}>
              <Stage slide={visibleSlide(d, p)} miniature readonly />
              <p>{p.notes}</p>
              <button
                onClick={() => {
                  go(p.id);
                  close();
                }}
              >
                Edit {p.name}
              </button>
            </article>
          ))}
        </div>
      </>
    );
  if (panel === 'Developer tools')
    return (
      <>
        <p>Slide structure · encoded media omitted. No scripts, VBA or COM add-ins execute.</p>
        <textarea
          aria-label="Slide structure"
          rows={14}
          readOnly
          value={JSON.stringify(
            s,
            (k, v) => (['src', 'poster'].includes(k) && v ? '[local media]' : v),
            2,
          )}
        />
      </>
    );
  const list = d.slides.flatMap((v, i) => {
    const issues = new Set<string>();
    if (v.hidden) issues.add('Hidden from show');
    if (!v.items.length) issues.add('Empty slide');
    if (!v.notes.trim()) issues.add('No speaker notes');
    for (const a of v.items) {
      if (a.kind === 'image' && !a.text) issues.add('Picture without description');
      if (a.jump && !d.slides.some((x) => x.id === a.jump && !x.hidden))
        issues.add('Missing or hidden target');
      if (a.kind === 'text' && a.text) {
        if (a.fontSize < 20) issues.add('Small text');
        if (a.color.toLowerCase() === (a.transparent ? v.background : a.fill).toLowerCase())
          issues.add('Text matches background');
        if (a.face && !document.fonts.check('14px "' + a.face + '"'))
          issues.add('Font not loaded · ' + a.face);
        if (
          a.text
            .split('\n')
            .reduce(
              (n, t) => n + Math.max(1, Math.ceil((t.length * a.fontSize * 0.53) / a.width)),
              0,
            ) *
            a.fontSize *
            (a.leading ?? 1.2) >
          a.height
        )
          issues.add('Possible text overflow');
      }
    }
    return issues.size
      ? [
          <button
            key={v.id}
            onClick={() => {
              go(v.id);
              close();
            }}
          >
            {i + 1}. {v.name} · {[...issues].join(', ')}
          </button>,
        ]
      : [];
  });
  return (
    <>
      <p>
        Quick checks for {d.slides.length} slides. Text fit is estimated. Open a result to inspect
        it.
      </p>
      {list.length ? list : <p>No issues found by these checks.</p>}
    </>
  );
}
