import { useState } from 'react';
import { useWords } from '../../lib/locale';
import { parseExtension, operations, type Extension } from './extensions';
type Step = Extension['steps'][number];
export default function RecipeBuilder({
  draft,
  change,
}: {
  draft: string;
  change: (s: string) => void;
}) {
  const t = useWords();
  const [step, pick] = useState<Step>('trim');
  let ext: Extension;
  try {
    ext = parseExtension(draft);
  } catch {
    return <p>Correct the JSON below to edit steps visually.</p>;
  }
  const save = (steps: Step[], name = ext.name) =>
    change(JSON.stringify({ version: 1, name, steps }, null, 2));
  function move(i: number, to: number) {
    const next = ext.steps.slice();
    next.splice(to, 0, ...next.splice(i, 1));
    save(next);
  }
  return (
    <details>
      <summary>{t('Build a recipe')}</summary>
      <label>
        {t('Recipe name')}
        <input
          key={ext.name}
          defaultValue={ext.name}
          maxLength={50}
          onBlur={(e) => {
            const v = e.target.value.trim();
            if (v) save(ext.steps, v);
            else e.target.value = ext.name;
          }}
        />
      </label>
      <ol>
        {ext.steps.map((v, i) => (
          <li key={i}>
            <div className="actions">
              <select
                aria-label={'Operation ' + (i + 1)}
                value={v}
                onChange={(e) =>
                  save(ext.steps.map((s, j) => (i === j ? (e.target.value as Step) : s)))
                }
              >
                {operations.map((op) => (
                  <option key={op}>{op}</option>
                ))}
              </select>
              <button
                disabled={i === 0}
                aria-label={'Move step ' + (i + 1) + ' up'}
                onClick={() => move(i, i - 1)}
              >
                ↑
              </button>
              <button
                disabled={i === ext.steps.length - 1}
                aria-label={'Move step ' + (i + 1) + ' down'}
                onClick={() => move(i, i + 1)}
              >
                ↓
              </button>
              <button
                disabled={ext.steps.length === 1}
                aria-label={'Delete step ' + (i + 1)}
                onClick={() => save(ext.steps.filter((_, j) => j !== i))}
              >
                {t('Delete')}
              </button>
            </div>
          </li>
        ))}
      </ol>
      <label>
        New operation
        <select value={step} onChange={(e) => pick(e.target.value as Step)}>
          {operations.map((op) => (
            <option key={op}>{op}</option>
          ))}
        </select>
      </label>
      <button disabled={ext.steps.length >= 12} onClick={() => save([...ext.steps, step])}>
        {t('Add step')}
      </button>
      <p role="status">{ext.steps.length} of 12 steps. Test on text before installing locally.</p>
    </details>
  );
}
