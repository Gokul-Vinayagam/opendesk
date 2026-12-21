import { useState } from 'react';
import { useDesk } from './context';
import { steps, transform } from '../../writer/desk/recipes';
export function TextTools() {
  const { s, panel, o, close, edit } = useDesk();
  const [id, pick] = useState(o?.id ?? s.items.find((v) => v.kind === 'text')?.id);
  const selected = s.items.find((a) => a.id === id);
  const [value, write] = useState(selected?.text ?? ''),
    [recipe, set] = useState('Trim spaces'),
    [sequence, list] = useState<string[]>([]);
  const mask = panel === 'Automation';
  return (
    <>
      <label>
        Text object
        <select
          value={id ?? ''}
          onChange={(v) => {
            pick(v.target.value);
            write(s.items.find((a) => a.id === v.target.value)?.text ?? '');
          }}
        >
          <option value="">Choose text</option>
          {s.items
            .filter((a) => ['text', 'rect', 'ellipse'].includes(a.kind))
            .map((a, i) => (
              <option key={a.id} value={a.id}>
                {i + 1}. {a.text.slice(0, 40)}
              </option>
            ))}
        </select>
      </label>
      {selected && (
        <>
          <label>
            Text preview
            <textarea
              rows={5}
              spellCheck
              lang={navigator.language}
              maxLength={32767}
              value={value}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          {panel === 'Spell check' ? (
            <p>
              Use the device spelling suggestions on underlined words. Availability depends on your
              keyboard and browser.
            </p>
          ) : (
            <>
              <label>
                Text action
                <select value={recipe} onChange={(e) => set(e.target.value)}>
                  {steps.map((cmd) => (
                    <option key={cmd}>{cmd}</option>
                  ))}
                </select>
              </label>
              {mask && (
                <>
                  <p>Local sequence · no external scripts or macros run.</p>
                  <button
                    disabled={sequence.length >= 20}
                    onClick={() => list([...sequence, recipe])}
                  >
                    Append step
                  </button>
                  <p>{sequence.join(' → ')}</p>
                  <button onClick={() => list([])}>Clear sequence</button>
                </>
              )}
              <button
                disabled={mask && !sequence.length}
                onClick={() => write((mask ? sequence : [recipe]).reduce(transform, value))}
              >
                Run on preview
              </button>
            </>
          )}
          {panel === 'Text studio' && (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={!!selected.shadow}
                  onChange={() =>
                    edit((a) => ({
                      ...a,
                      items: a.items.map((v) => (v === selected ? { ...v, shadow: !v.shadow } : v)),
                    }))
                  }
                />{' '}
                Text shadow
              </label>
              <label>
                Line height
                <input
                  type="number"
                  min=".8"
                  max="3"
                  step=".1"
                  value={selected.leading ?? 1.2}
                  onChange={(e) =>
                    edit((a) => ({
                      ...a,
                      items: a.items.map((v) =>
                        v === selected ? { ...v, leading: +e.target.value } : v,
                      ),
                    }))
                  }
                />
              </label>
              <label>
                Character spacing
                <input
                  type="range"
                  min="-2"
                  max="16"
                  value={selected.tracking ?? 0}
                  onChange={(e) =>
                    edit((a) => ({
                      ...a,
                      items: a.items.map((v) =>
                        v === selected ? { ...v, tracking: +e.target.value } : v,
                      ),
                    }))
                  }
                />
              </label>
            </>
          )}
          <button
            onClick={() => {
              if (
                edit((a) => ({
                  ...a,
                  items: a.items.map((v) => (v.id === id ? { ...v, text: value } : v)),
                }))
              )
                close();
            }}
          >
            Apply text
          </button>
        </>
      )}
    </>
  );
}
