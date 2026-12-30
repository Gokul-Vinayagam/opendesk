import { useWords } from '../../lib/locale';
import type { Match, Decision, Side } from './tableMerge';
export default function ResolveRow({
  row: r,
  headings,
  decision,
  choose,
}: {
  row: Match;
  headings?: string[];
  decision?: Decision;
  choose: (d?: Decision) => void;
}) {
  const t = useWords();
  const fields = decision instanceof Map ? decision : undefined;
  const label = r.label ?? r.key;
  return (
    <fieldset>
      <legend>
        {label} · {r.state}
      </legend>
      <label>
        {t('Keep for')} {label}
        <select
          aria-label={t('Keep for') + ' ' + label}
          value={
            fields
              ? 'Fields'
              : typeof decision === 'string'
                ? decision
                : r.state === 'Changed'
                  ? ''
                  : r.left
                    ? 'Current'
                    : 'Incoming'
          }
          onChange={(e) => {
            const v = e.target.value;
            choose(v === 'Fields' ? new Map() : v ? (v as Side | 'Omit') : undefined);
          }}
        >
          {r.state === 'Changed' && <option value="">{t('Choose a version')}</option>}
          {r.left && <option value="Current">{t('Current')}</option>}
          {r.right && <option value="Incoming">{t('Incoming')}</option>}
          {r.state === 'Changed' && <option value="Fields">{t('Choose by field')}</option>}
          <option value="Omit">{t('Omit')}</option>
        </select>
      </label>
      {(r.left ?? r.right ?? []).map((_, i) => {
        if (r.left && r.right && r.left[i] === r.right[i]) return null;
        const heading = headings?.[i] || 'Column ' + (i + 1);
        return (
          <div key={i} style={{ whiteSpace: 'pre-wrap', paddingBlock: 4 }}>
            <strong>{heading}</strong>{' '}
            {r.left && (
              <>
                {t('Current')} “{r.left[i]}”{' '}
              </>
            )}
            {r.right && (
              <>
                {t('Incoming')} “{r.right[i]}”
              </>
            )}
            {fields && (
              <select
                aria-label={t('Keep for') + ' ' + label + ' · ' + heading}
                value={fields.get(i) ?? ''}
                onChange={(e) => {
                  const next = new Map(fields);
                  if (e.target.value) next.set(i, e.target.value as Side);
                  else next.delete(i);
                  choose(next);
                }}
              >
                <option value="">{t('Choose a version')}</option>
                <option value="Current">{t('Current')}</option>
                <option value="Incoming">{t('Incoming')}</option>
              </select>
            )}
          </div>
        );
      })}
    </fieldset>
  );
}
