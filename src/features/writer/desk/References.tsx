import { useState, useEffect } from 'react';
import { useTools, selected } from './context';
import { anchorFor, tag, ranges, clearTag } from './markup';
import { outline } from '../inspect';
import { getSetting, putSetting } from '../../../lib/storage';
import type { Editor } from '@tiptap/core';
const tags: Record<string, string> = {
  'New comment': 'comment',
  Comments: 'comment',
  Bookmark: 'bookmark',
  'Cross-reference': 'bookmark',
  Caption: 'caption',
  'Mark entry': 'indexTerm',
  Citations: 'citation',
  'Source library': 'citation',
};
function entries(e: Editor, kind: string, depth: number) {
  if (kind === 'Contents')
    return outline(e)
      .filter((h) => h.level <= depth)
      .map((h) => '  '.repeat(h.level - 1) + h.text);
  if (kind === 'Figures') return ranges(e, 'caption').map((r) => r.text);
  const results = ranges(e, kind === 'Index' ? 'indexTerm' : 'citation');
  return [...new Set(results.map((r) => r.label))].sort((a, b) => a.localeCompare(b));
}
export function Directory() {
  const { e, panel, close, report } = useTools();
  const [depth, set] = useState(3);
  const kind =
    panel === 'Table of figures'
      ? 'Figures'
      : panel === 'Insert index'
        ? 'Index'
        : panel === 'Bibliography'
          ? 'Bibliography'
          : 'Contents';
  const rows = entries(e, kind, depth);
  function update() {
    const tr = e.state.tr;
    e.state.doc.descendants((n, pos) => {
      if (n.type.name !== 'contents') return;
      const title = String(n.attrs.kind);
      tr.setNodeMarkup(pos, undefined, {
        ...n.attrs,
        entries: entries(e, title, Number(n.attrs.depth)),
      });
    });
    if (!tr.docChanged)
      return report('Insert a contents table, figure list, bibliography or index first.');
    e.view.dispatch(tr);
    close();
  }
  return (
    <>
      {kind === 'Contents' && (
        <label>
          Heading levels
          <select value={depth} onChange={(v) => set(Number(v.target.value))}>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      )}
      {rows.length ? (
        <ol>
          {rows.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ol>
      ) : (
        <p>
          First add{' '}
          {kind === 'Index'
            ? 'marked entries'
            : kind === 'Figures'
              ? 'captions'
              : kind === 'Bibliography'
                ? 'citations'
                : 'headings'}
          .
        </p>
      )}
      <button
        disabled={!rows.length}
        onClick={() => {
          e.commands.insertContent({ type: 'contents', attrs: { kind, depth, entries: rows } });
          close();
        }}
      >
        Insert {kind.toLowerCase()}
      </button>
      <button onClick={update}>Refresh all tables and indexes</button>
    </>
  );
}
export function Annotations() {
  const { e, panel, close, report, work } = useTools();
  const kind = tags[panel];
  const [anchor] = useState(() => anchorFor(e, kind));
  const quote = e.state.doc.textBetween(anchor.from, anchor.to, ' ').trim();
  const rows = ranges(e, kind);
  const [value, set] = useState(kind === 'indexTerm' ? selected(e) : '');
  const [library, load] = useState<string[]>([]);
  const source = kind === 'citation';
  const key = 'writer-sources';
  useEffect(() => {
    if (source)
      void getSetting(key)
        .then((raw) => load(JSON.parse(raw ?? '[]')))
        .catch(() => report('Could not load saved sources.'));
  }, [source, report]);
  function add() {
    const label = value.trim();
    const content =
      kind === 'caption'
        ? 'Figure ' + (rows.length + 1) + '. ' + label
        : source
          ? '(' + label + ')'
          : undefined;
    if (!tag(e, kind, label, content, anchor))
      return report('Select the words in your document first.');
    close();
  }
  return (
    <>
      {panel !== 'Cross-reference' && (
        <>
          <label>
            {kind === 'comment'
              ? 'Comment text'
              : kind === 'bookmark'
                ? 'Bookmark name'
                : source
                  ? 'Source · author, title and year'
                  : 'Entry text'}
            <input maxLength={600} value={value} onChange={(v) => set(v.target.value)} />
          </label>
          {!['caption', 'citation'].includes(kind) &&
            (quote ? (
              <p>
                {anchor.paragraph ? 'Current paragraph' : 'Selected text'} · “{quote.slice(0, 96)}
                {quote.length > 96 ? '…' : ''}”
              </p>
            ) : (
              <p>Select words before adding a new entry.</p>
            ))}
          <button disabled={!value.trim()} onClick={add}>
            {source ? 'Insert citation' : kind === 'comment' ? 'Add comment' : 'Add entry'}
          </button>
        </>
      )}
      {source && (
        <>
          <button
            disabled={!value.trim()}
            onClick={() =>
              void work(async () => {
                const next = [...new Set([value.trim(), ...library])].slice(0, 500);
                await putSetting(key, JSON.stringify(next));
                load(next);
              })
            }
          >
            Save source
          </button>
          {library.map((t) => (
            <div className="wd-row" key={t}>
              <button onClick={() => set(t)}>{t}</button>
              <button
                onClick={() =>
                  void work(async () => {
                    const next = library.filter((v) => v !== t);
                    await putSetting(key, JSON.stringify(next));
                    load(next);
                  })
                }
              >
                Forget
              </button>
            </div>
          ))}
        </>
      )}
      {panel === 'Cross-reference' && !rows.length && (
        <p>Bookmark some text first. Cross-references insert the current bookmark text.</p>
      )}
      {rows.map((row) => (
        <div className="wd-card" key={row.id}>
          <strong>{row.label}</strong>
          <p>{row.text}</p>
          <button
            onClick={() => {
              e.chain().setTextSelection({ from: row.from, to: row.to }).scrollIntoView().run();
              close();
            }}
          >
            Go to text
          </button>
          {panel === 'Cross-reference' ? (
            <button
              onClick={() => {
                e.commands.insertContent({
                  type: 'text',
                  text: row.text,
                  marks: [{ type: 'reference', attrs: { uid: row.id, label: row.label } }],
                });
                close();
              }}
            >
              Insert reference
            </button>
          ) : (
            <button onClick={() => clearTag(e, kind, row.id)}>
              {kind === 'comment' ? 'Resolve comment' : 'Remove marker'}
            </button>
          )}
        </div>
      ))}
    </>
  );
}
