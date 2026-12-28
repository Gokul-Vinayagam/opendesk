import { useState } from 'react';
import type { Editor } from '@tiptap/core';
import { matches } from './inspect';
export default function FindReplace({ editor }: { editor: Editor }) {
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [sensitive, setSensitive] = useState(false);
  const [status, setStatus] = useState('');
  const [index, setIndex] = useState(0);
  const find = () => {
    const results = matches(editor, query, sensitive);
    if (!results.length) {
      setStatus('No matches');
      return;
    }
    const found = results[index % results.length];
    editor
      .chain()
      .focus()
      .setTextSelection({ from: found.from, to: found.to })
      .scrollIntoView()
      .run();
    setIndex(index + 1);
    setStatus(`${(index % results.length) + 1} of ${results.length} matches`);
  };
  const replace = (all: boolean) => {
    const results = matches(editor, query, sensitive);
    const selected = all
      ? results
      : results.filter((r) => r.from >= editor.state.selection.from).slice(0, 1);
    const tr = editor.state.tr;
    for (const match of [...selected].reverse()) tr.insertText(replacement, match.from, match.to);
    editor.view.dispatch(tr);
    setStatus(`Replaced ${selected.length} match(es)`);
  };
  return (
    <div className="writer-form">
      <label>
        Find text
        <input
          id="writer-find"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIndex(0);
          }}
        />
      </label>
      <label>
        Replace with
        <input value={replacement} onChange={(e) => setReplacement(e.target.value)} />
      </label>
      <label>
        <input
          type="checkbox"
          checked={sensitive}
          onChange={(e) => setSensitive(e.target.checked)}
        />
        Match case
      </label>
      <div className="writer-controls">
        <button onClick={find} disabled={!query}>
          Find next
        </button>
        <button disabled={!query} onClick={() => replace(false)}>
          Replace next
        </button>
        <button disabled={!query} onClick={() => replace(true)}>
          Replace all
        </button>
      </div>
      <p role="status">{status}</p>
    </div>
  );
}
