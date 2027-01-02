import { useState } from 'react';
import { useWords } from '../../lib/locale';
import { downloadRows } from '../../lib/csvCopy';
import type { TableAction } from './tableInput';

export default function CheckedRows({
  passing,
  excluded,
  header,
  action,
}: {
  passing: string[][];
  excluded: string[][];
  header: number;
  action?: TableAction;
}) {
  const t = useWords(),
    [error, say] = useState('');
  const count = passing.length - header,
    omitted = excluded.length - header;
  function apply() {
    if (
      !action ||
      !count ||
      !confirm(
        action.label +
          '? Use ' +
          count +
          ' passing rows and leave out ' +
          omitted +
          '. ' +
          (action.keep
            ? 'This saves a separate copy.'
            : 'This replaces the current input. Download a copy of excluded rows first if needed.'),
      )
    )
      return;
    try {
      say('');
      action.apply(passing);
    } catch (e) {
      say(e instanceof Error ? e.message : 'Review this selection.');
    }
  }
  return (
    <details>
      <summary>{t('Separate checked rows')}</summary>
      <p role="status">
        {t('Passing')} · {count} · {t('Excluded')} · {omitted}
      </p>
      <p>
        Uses all checked rows, including those hidden by the issue search. Every occurrence of a
        repeated key or unique value stays out of the passing copy, including the first. Both CSV
        files keep the original column order.
      </p>
      {count > 0 && (
        <button type="button" onClick={() => downloadRows(passing, 'Passing rows')}>
          {t('Download passing rows')}
        </button>
      )}
      <button type="button" onClick={() => downloadRows(excluded, 'Excluded rows')}>
        {t('Download excluded rows')}
      </button>
      {count > 0 && action && (
        <button type="button" onClick={apply}>
          {t('Use passing rows')} · {action.label}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
