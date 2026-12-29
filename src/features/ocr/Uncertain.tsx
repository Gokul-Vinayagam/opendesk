import { useMemo, useState } from 'react';
import { useWords } from '../../lib/locale';
import type { OcrProject } from './types';
import { uncertain, correctMatch } from './reviewLines';
export default function Uncertain({
  project,
  update,
  disabled,
}: {
  project: OcrProject;
  update: (fn: (p: OcrProject) => OcrProject) => void;
  disabled: boolean;
}) {
  const t = useWords(),
    [value, adjust] = useState(70),
    [open, toggle] = useState(false),
    [start, move] = useState(0),
    [status, say] = useState('');
  const items = useMemo(() => (open ? uncertain(project, value) : []), [project, value, open]);
  const page = Math.min(start, Math.max(0, Math.ceil(items.length / 10) - 1));
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>{t('Review uncertain lines')}</summary>
      <p>
        Check the lowest word or line confidence first. Corrections keep the original coordinates
        and scanned image.
      </p>
      <fieldset disabled={disabled}>
        <label>
          Below {value}% confidence
          <input
            type="range"
            min="1"
            max="100"
            value={value}
            onChange={(e) => {
              adjust(+e.target.value);
              move(0);
            }}
          />
        </label>
        <p>{items.length} lines to check</p>
        <button disabled={!page} onClick={() => move(page - 1)}>
          Previous lines
        </button>
        <button disabled={(page + 1) * 10 >= items.length} onClick={() => move(page + 1)}>
          More lines
        </button>
        {items.slice(page * 10, page * 10 + 10).map((hit) => (
          <form
            key={hit.id + ':' + hit.line + ':' + hit.value}
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget),
                next = String(form.get('value')),
                all = form.has('all');
              if (all && !confirm('Change every identical uncorrected line on every page?')) return;
              try {
                const result = correctMatch(project, hit, next, all);
                update((p) => (p === project ? result : correctMatch(p, hit, next, all)));
                say('Correction applied.');
              } catch (e) {
                say(e instanceof Error ? e.message : 'Cannot apply correction.');
              }
            }}
          >
            <label>
              {hit.name} · Page {hit.page} · Line {hit.line + 1} · {Math.round(hit.score)}%
              <input
                name="value"
                maxLength={4000}
                defaultValue={hit.value}
                style={{ width: '100%' }}
              />
            </label>
            <label>
              <input name="all" type="checkbox" />
              All identical uncorrected lines
            </label>
            <button type="submit">{t('Apply correction')}</button>
          </form>
        ))}
      </fieldset>
      <p role="status">{status}</p>
    </details>
  );
}
