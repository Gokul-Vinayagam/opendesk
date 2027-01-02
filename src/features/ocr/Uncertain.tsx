import './scanLine.css';
import { useMemo, useState } from 'react';
import { useWords } from '../../lib/locale';
import type { OcrProject } from './types';
import ScanLine from './ScanLine';
import { uncertain, correctMatch, verifyLine } from './reviewLines';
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
    [allScores, include] = useState(false),
    [verified, completed] = useState(false),
    [crop, inspect] = useState(''),
    [start, move] = useState(0),
    [status, say] = useState('');
  const items = useMemo(
    () => (open ? uncertain(project, allScores ? 101 : value, verified) : []),
    [project, value, open, allScores, verified],
  );
  const page = Math.min(start, Math.max(0, Math.ceil(items.length / 10) - 1));
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>{t('Review uncertain lines')}</summary>
      <p>
        Check the lowest word or line confidence first. Corrections keep the original coordinates
        and scanned image.
      </p>
      <fieldset className="ocr-line-review" disabled={disabled}>
        <label>
          <input
            type="checkbox"
            checked={verified}
            onChange={(e) => {
              completed(e.target.checked);
              move(0);
              inspect('');
            }}
          />
          {t('Show verified lines')}
        </label>
        {!verified && (
          <label>
            <input
              type="checkbox"
              checked={allScores}
              onChange={(e) => {
                include(e.target.checked);
                move(0);
              }}
            />
            {t('Review all confidence levels')}
          </label>
        )}
        {!verified && !allScores && (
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
        )}
        <p role="status">
          {items.length} {verified ? 'verified lines' : 'lines to check'}
        </p>
        <button disabled={!page} onClick={() => move(page - 1)}>
          Previous lines
        </button>
        <button disabled={(page + 1) * 10 >= items.length} onClick={() => move(page + 1)}>
          More lines
        </button>
        {items.slice(page * 10, page * 10 + 10).map((hit) => {
          const key = hit.id + ':' + hit.line;
          const scan = project.pages.find((p) => p.id === hit.id);
          return (
            <form
              key={hit.id + ':' + hit.line + ':' + hit.value}
              onSubmit={(e) => {
                e.preventDefault();
                if (verified) return;
                const form = new FormData(e.currentTarget),
                  next = String(form.get('value')),
                  all = form.has('all');
                if (all && !confirm('Change every identical uncorrected line on every page?'))
                  return;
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
                  readOnly={verified}
                  maxLength={4000}
                  defaultValue={hit.value}
                  style={{ width: '100%' }}
                />
              </label>
              {scan?.image && (
                <>
                  <button
                    type="button"
                    aria-expanded={key === crop}
                    onClick={() => inspect(crop === key ? '' : key)}
                  >
                    {t(crop === key ? 'Hide scan' : 'Show scan')}
                  </button>
                  {key === crop && <ScanLine page={scan} index={hit.line} />}
                </>
              )}
              <button
                type="button"
                onClick={(e) => {
                  if (
                    e.currentTarget.form &&
                    new FormData(e.currentTarget.form).get('value') !== hit.value
                  ) {
                    say('Apply the correction or restore the original text first.');
                    return;
                  }
                  const next = verifyLine(project, hit, !verified);
                  update((p) => (p === project ? next : verifyLine(p, hit, !verified)));
                  say(verified ? 'Line reopened.' : 'Line verified.');
                  inspect('');
                }}
              >
                {t(verified ? 'Reopen line' : 'Mark as verified')}
              </button>
              {!verified && (
                <>
                  <label>
                    <input name="all" type="checkbox" />
                    All identical uncorrected, unverified lines
                  </label>
                  <button type="submit">{t('Apply correction')}</button>
                </>
              )}
            </form>
          );
        })}
      </fieldset>
      <p role="status">{status}</p>
    </details>
  );
}
