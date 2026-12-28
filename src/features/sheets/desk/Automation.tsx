import { useState } from 'react';
import { useStudio } from './studio';
import { steps, recipe } from './recipe';
function save(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  const el = document.createElement('a');
  el.href = url;
  el.download = name;
  el.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function Scripts() {
  const { e, b, panel } = useStudio(),
    ext = panel === 'Python editor' ? 'py' : 'bas';
  const key = 'sheet-source-' + b.id + '-' + ext;
  const [text, set] = useState(() => {
      try {
        return localStorage.getItem(key) ?? '';
      } catch {
        return '';
      }
    }),
    [message, say] = useState('');
  return (
    <>
      <p>
        Plain text editing only. Scripts never run in OpenDesk. Drafts stay in this browser,
        separate from the workbook.
      </p>
      <label>
        Open source file
        <input
          type="file"
          accept={'.' + ext + ',.txt'}
          onChange={(ev) => {
            const file = ev.target.files?.[0];
            if (file)
              e.run(async () => {
                if (file.size > 500000) throw Error('Choose source under 500 kB.');
                set(await file.text());
                say(file.name);
              });
          }}
        />
      </label>
      <textarea
        rows={12}
        aria-label="Script source"
        spellCheck={false}
        value={text}
        maxLength={500000}
        onChange={(v) => {
          set(v.target.value);
          say('Unsaved source');
        }}
      />
      <button
        onClick={() =>
          e.act(() => {
            localStorage.setItem(key, text);
            say('Draft saved on this device.');
          })
        }
      >
        Save draft locally
      </button>
      <button onClick={() => save(text, b.name + '.' + ext)}>Download .{ext}</button>
      <small>{message}</small>
    </>
  );
}
export function Automation() {
  const { e, r, change } = useStudio();
  const [list, set] = useState<string[]>([]),
    [action, choose] = useState(steps[0]),
    [name, title] = useState('Cleanup'),
    [message, say] = useState('');
  const key = 'sheets-recipe-' + name.trim();
  return (
    <>
      <p>
        Build a macro from built-in operations. Review each step before applying to {r}. One Undo
        restores the entire selection. External code cannot run.
      </p>
      <label>
        Macro name
        <input value={name} maxLength={60} onChange={(v) => title(v.target.value)} />
      </label>
      <div className="sh-cloud">
        <button
          disabled={!name.trim() || !list.length}
          onClick={() =>
            e.act(() => {
              localStorage.setItem(key, JSON.stringify(list));
              say('Saved on this device.');
            })
          }
        >
          Save macro
        </button>
        <button
          disabled={!name.trim()}
          onClick={() =>
            e.act(() => {
              const rows: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
              if (
                !Array.isArray(rows) ||
                rows.length > 12 ||
                !rows.every((t) => typeof t === 'string' && steps.includes(t))
              )
                throw Error('No matching local macro.');
              set(rows);
              say('Loaded ' + name);
            })
          }
        >
          Load macro
        </button>
      </div>
      <label>
        Operation
        <select value={action} onChange={(v) => choose(v.target.value)}>
          {steps.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <button
        disabled={list.length >= 12}
        onClick={() => {
          set([...list, action]);
          say('');
        }}
      >
        Add step
      </button>
      {list.map((s, i) => (
        <button
          key={i}
          onClick={() => {
            set(list.filter((_, j) => i !== j));
            say('');
          }}
        >
          {i + 1}. {s} · Remove
        </button>
      ))}
      <button disabled={!list.length} onClick={() => change((s) => recipe(s, r, list))}>
        Run macro on {r}
      </button>
      <small>{message}</small>
    </>
  );
}
