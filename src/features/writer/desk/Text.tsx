import { useState } from 'react';
import { useTools, selected, insertText } from './context';
import { proof, recipe, steps } from './recipes';
import { getSetting, putSetting } from '../../../lib/storage';
export function Formatting() {
  const { e, close } = useTools();
  const [color, set] = useState('#fff0bf');
  const type = e.isActive('heading') ? 'heading' : 'paragraph';
  const attrs = e.getAttributes(type);
  return (
    <>
      <div className="wd-row">
        {(
          [
            ['drop', 'Drop cap'],
            ['frame', 'Paragraph border'],
            ['spaced', 'Wide spacing'],
          ] as const
        ).map(([k, name]) => (
          <button
            key={k}
            aria-pressed={!!attrs[k]}
            onClick={() => e.commands.updateAttributes(type, { [k]: !attrs[k] })}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="wd-row">
        <label>
          Paragraph shading
          <input type="color" value={color} onChange={(v) => set(v.target.value)} />
        </label>
        <button onClick={() => e.commands.updateAttributes(type, { shade: color })}>Shade</button>
        <button onClick={() => e.commands.updateAttributes(type, { shade: null })}>
          Clear shading
        </button>
      </div>
      <div className="wd-row">
        <button
          onClick={() => {
            e.commands.selectAll();
            close();
          }}
        >
          Select all
        </button>
        <button
          onClick={() => {
            e.commands.selectTextblockStart();
            e.chain()
              .setTextSelection({
                from: e.state.selection.$from.start(),
                to: e.state.selection.$from.end(),
              })
              .run();
            close();
          }}
        >
          Select paragraph
        </button>
      </div>
    </>
  );
}
export function Recipes() {
  const { e, panel, work, close, say } = useTools();
  const text = selected(e);
  const [sequence, sequenceSet] = useState<string[]>(
    panel === 'Polish'
      ? steps.slice(4, 7)
      : panel === 'Shorten phrases' || panel === 'Expand contractions'
        ? [panel]
        : [],
  );
  const [cmd, choose] = useState(steps[0]);
  const result = recipe(text, sequence);
  return (
    <>
      <p>
        Applies a local sequence to selected words as plain text. Review the result before
        replacing. Imported scripts and VBA stay disabled.
      </p>
      <div className="wd-row">
        <label>
          Step
          <select value={cmd} onChange={(v) => choose(v.target.value)}>
            {steps.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <button disabled={sequence.length >= 20} onClick={() => sequenceSet([...sequence, cmd])}>
          Add step
        </button>
        <button onClick={() => sequenceSet([])}>Clear steps</button>
      </div>
      {sequence.map((name, i) => (
        <button key={i} onClick={() => sequenceSet(sequence.filter((_, j) => j !== i))}>
          {i + 1}. {name} ×
        </button>
      ))}
      <div className="wd-row">
        <button
          disabled={!sequence.length}
          onClick={() =>
            void work(async () => {
              await putSetting('writer-recipe', JSON.stringify(sequence));
              say('Saved on this device.');
            })
          }
        >
          Save sequence
        </button>
        <button
          onClick={() =>
            void work(async () => {
              const arr = JSON.parse((await getSetting('writer-recipe')) ?? '[]') as string[];
              recipe('', arr);
              if (arr.length) sequenceSet(arr);
              else say('No saved sequence yet.');
            })
          }
        >
          Load sequence
        </button>
      </div>
      <label>
        Preview
        <textarea
          readOnly
          rows={4}
          value={result}
          placeholder="Select text in the document first."
        />
      </label>
      <button
        disabled={!result || result === text}
        onClick={() => {
          insertText(e, result);
          close();
        }}
      >
        Replace selection
      </button>
    </>
  );
}
export function Analysis() {
  const { e, panel } = useTools();
  const text = selected(e) || e.getText();
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const missing = new Set<string>();
  e.state.doc.descendants((n) => {
    for (const m of n.marks) {
      const f = m.attrs.fontFamily;
      if (typeof f === 'string' && /^[\w -]+$/.test(f)) {
        const c = document.createElement('canvas').getContext('2d');
        if (!c || missing.has(f)) continue;
        const measure = (font: string) => {
          c.font = '40px ' + font;
          return c.measureText('OpenDesk wmMSil123').width;
        };
        if (['monospace', 'serif'].every((t) => measure('"' + f + '",' + t) === measure(t)))
          missing.add(f);
      }
    }
  });
  const issues = proof(text, panel);
  return (
    <>
      <p>
        {selected(e) ? 'Selected text' : 'Whole document'} · {words} words ·{' '}
        {Array.from(text).length} characters · {Math.ceil(words / 220)} min reading time
      </p>
      {panel === 'Word count' ? (
        <>
          <p>
            {text.replace(/\s/g, '').length} characters without spaces ·{' '}
            {text.split(/\n+/).filter(Boolean).length} text blocks
          </p>
          <p>Potential font substitutions · {[...missing].join(', ') || 'None detected'}</p>
        </>
      ) : (
        <>
          <small>
            {panel === 'Proofread'
              ? 'Local English writing checks. For spelling, enable Spelling and use the browser correction menu.'
              : 'Local heading and keyword checks only. Verify content yourself.'}
          </small>
          {issues.length ? (
            issues.map((t, i) => <p key={i}>{t}</p>)
          ) : (
            <p>No common issues detected.</p>
          )}
        </>
      )}
    </>
  );
}
