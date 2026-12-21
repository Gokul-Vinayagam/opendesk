import { useState } from 'react';
import { useDesk } from './context';
import { fonts } from './format';
import { safeLink } from './extras';
export function Comments() {
  const { d, s, go, edit, change, close } = useDesk();
  const [text, write] = useState(''),
    [author, set] = useState('Me'),
    [all, show] = useState(false);
  const comments = d.slides.flatMap((page, i) => page.comments?.map((c) => ({ page, i, c })) ?? []);
  const rows = comments.filter((r) => all || r.page === s);
  function move(dir: number) {
    const n = d.slides.indexOf(s);
    for (let j = 1; j <= d.slides.length; j++) {
      const page = d.slides[(d.slides.length + n + j * dir) % d.slides.length];
      if (page.comments?.length) {
        go(page.id);
        show(false);
        return;
      }
    }
  }
  return (
    <>
      <label>
        Author
        <input maxLength={80} value={author} onChange={(v) => set(v.target.value)} />
      </label>
      <label>
        Comment on slide {d.slides.indexOf(s) + 1}
        <textarea maxLength={4000} value={text} onChange={(v) => write(v.target.value)} />
      </label>
      <button
        disabled={!text.trim()}
        onClick={() => {
          if (
            edit((v) => ({
              ...v,
              comments: [
                ...(v.comments ?? []),
                { text: text.trim(), author: author.trim() || 'Me', id: crypto.randomUUID() },
              ],
            }))
          )
            write('');
        }}
      >
        Add comment
      </button>
      <small>
        Private review comments stay in your native project. They are omitted from PPTX and PDF.
      </small>
      <div className="sd-line">
        <button disabled={!comments.length} onClick={() => move(-1)}>
          Previous marked slide
        </button>
        <button disabled={!comments.length} onClick={() => move(1)}>
          Next marked slide
        </button>
        <label>
          <input type="checkbox" checked={all} onChange={(v) => show(v.target.checked)} />
          All slides ({comments.length})
        </label>
      </div>
      {rows.map(({ c, i, page }) => (
        <article key={page.id + c.id}>
          <b>
            {c.author} · Slide {i + 1}
            {c.resolved ? ' · Resolved' : ''}
          </b>
          <p>{c.text}</p>
          <div className="sd-line">
            <button
              onClick={() => {
                go(page.id);
                close();
              }}
            >
              Go to slide
            </button>
            <button
              onClick={() =>
                change((d) => ({
                  ...d,
                  slides: d.slides.map((v) =>
                    v.id !== page.id
                      ? v
                      : {
                          ...v,
                          comments: v.comments?.map((x) =>
                            x.id === c.id ? { ...x, resolved: !x.resolved } : x,
                          ),
                        },
                  ),
                }))
              }
            >
              {c.resolved ? 'Reopen' : 'Resolve'}
            </button>
            <button
              onClick={() =>
                change((d) => ({
                  ...d,
                  slides: d.slides.map((v) =>
                    v.id !== page.id
                      ? v
                      : { ...v, comments: v.comments?.filter((x) => x.id !== c.id) },
                  ),
                }))
              }
            >
              Delete comment
            </button>
          </div>
        </article>
      ))}
    </>
  );
}
export function Format() {
  const { d, panel, o, patch, close, change, edit } = useDesk();
  const [face, font] = useState('Arial');
  const [url, link] = useState(o?.link ?? ''),
    [target, jump] = useState(o?.jump ?? '');
  if (panel === 'Unify fonts')
    return (
      <>
        <label>
          Font for all text boxes
          <select value={face} onChange={(e) => font(e.target.value)}>
            {fonts.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
        <button
          onClick={() => {
            if (
              change((d) => {
                const map = (a: (typeof d.slides)[number]['items']) =>
                  a.map((v) => (v.kind === 'text' ? { ...v, face } : v));
                return {
                  ...d,
                  master: d.master && map(d.master),
                  slides: d.slides.map((v) => ({ ...v, items: map(v.items) })),
                };
              })
            )
              close();
          }}
        >
          Apply font throughout
        </button>
      </>
    );
  if (panel === 'Link and action')
    return !o || !['text', 'image', 'ellipse', 'rect'].includes(o.kind) ? (
      <p>Select a text box, picture or shape first.</p>
    ) : (
      <>
        <label>
          Web address or mailto
          <input
            type="url"
            value={url}
            onChange={(e) => {
              jump('');
              link(e.target.value);
            }}
          />
        </label>
        <label>
          Or jump to slide
          <select
            value={target}
            onChange={(e) => {
              link('');
              jump(e.target.value);
            }}
          >
            <option value="">No action</option>
            {d.slides.map((v, i) => (
              <option value={v.id} key={v.id}>
                {i + 1}. {v.name}
              </option>
            ))}
          </select>
        </label>
        <p>
          Activate this object during the show. Hidden slides and slides outside the show are
          skipped.
        </p>
        {url && !safeLink(url) && (
          <p>Use a complete https://, http:// or mailto: address without spaces or credentials.</p>
        )}
        <button
          disabled={!!url && !safeLink(url)}
          onClick={() => {
            if (patch({ link: url || undefined, jump: target || undefined })) close();
          }}
        >
          Save action
        </button>
      </>
    );
  if (panel === 'Arrange')
    return !o ? (
      <p>Select an object to align it on this slide.</p>
    ) : (
      <div className="sd-choices">
        {['Left', 'Center', 'Right', 'Top', 'Middle', 'Bottom'].map((key, i) => (
          <button
            key={key}
            onClick={() =>
              patch(
                i < 3 ? { x: ((1280 - o.width) * i) / 2 } : { y: ((720 - o.height) * (i - 3)) / 2 },
              )
            }
          >
            {key}
          </button>
        ))}
        <button onClick={() => patch({ rotation: (o.rotation + 90) % 360 })}>Rotate 90°</button>
        {['Front', 'Back'].map((key, i) => (
          <button
            key={key}
            onClick={() =>
              edit((v) => {
                const a = v.items.filter((n) => n !== o);
                return { ...v, items: i ? [o, ...a] : [...a, o] };
              })
            }
          >
            {key}
          </button>
        ))}
      </div>
    );
  return null;
}
