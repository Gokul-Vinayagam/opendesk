import { useState } from 'react';
import { useWords } from '../../lib/locale';
import { createTextFile, downloadFile } from '../../lib/storage';
import { hasArgument, kinds, loadProfile, validRules, type Rule } from './columnChecks';

export default function ColumnChecks({
  names,
  named,
  keyColumn,
  selectKey,
  rules,
  change,
}: {
  names: string[];
  named: boolean;
  keyColumn: number;
  selectKey: (index: number) => void;
  rules: Rule[];
  change: (checks: Rule[]) => void;
}) {
  const t = useWords();
  const [column, select] = useState(0),
    [kind, check] = useState<Rule['kind']>('required'),
    [value, enter] = useState(''),
    [error, say] = useState('');
  const options = Object.keys(kinds) as Rule['kind'][];
  function update(next: Rule[]) {
    change(next);
    say('');
  }
  function add() {
    try {
      update(validRules([...rules, { column, kind, value }], names.length));
      enter('');
    } catch (e) {
      say(e instanceof Error ? e.message : 'Check these settings.');
    }
  }
  function save() {
    const blob = new Blob(
      [JSON.stringify({ version: 2, columns: names, checks: rules, key: keyColumn, named })],
      {
        type: 'application/json',
      },
    );
    if (blob.size > 60000) {
      say('Shorten headings or checks to stay within 60 KB.');
      return;
    }
    downloadFile({
      ...createTextFile('Table.checks.json'),
      blob,
      size: blob.size,
      type: blob.type,
    });
    say('');
  }
  async function load(file: File) {
    try {
      if (file.size > 60000) throw Error('Choose a checks file under 60 KB.');
      const next = loadProfile(await file.text(), names, named);
      if (
        (next.moved || rules.length || (next.key !== undefined && next.key !== keyColumn)) &&
        !confirm(
          next.moved
            ? 'Column order changed. Match checks by heading and use key column ' +
                ((next.key ?? keyColumn) + 1) +
                '?'
            : 'Replace the current column checks and load the saved key if available?',
        )
      )
        return;
      if (next.key !== undefined) selectKey(next.key);
      update(next.rules);
    } catch (e) {
      say(
        e instanceof SyntaxError
          ? 'Unreadable checks file.'
          : e instanceof Error
            ? e.message
            : 'Check this file.',
      );
    }
  }
  return (
    <details>
      <summary>
        {t('Column checks')} ({rules.length})
      </summary>
      <p>
        Flag records before export. Empty cells pass unless required. Values are trimmed and
        case-sensitive. Character limits count spaces. Checks leave the source unchanged.
      </p>
      <label>
        {t('Column to check')}
        <select
          aria-label={t('Column to check')}
          value={column}
          onChange={(e) => select(Number(e.target.value))}
        >
          {names.map((name, i) => (
            <option key={i} value={i}>
              {i + 1} · {name.slice(0, 60)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t('Check type')}
        <select
          aria-label={t('Check type')}
          value={kind}
          onChange={(e) => {
            check(e.target.value as Rule['kind']);
            enter('');
          }}
        >
          {options.map((opt) => (
            <option key={opt} value={opt}>
              {t(kinds[opt])}
            </option>
          ))}
        </select>
      </label>
      {hasArgument(kind) && (
        <label>
          {kind === 'list' ? t('Choices separated by |') : t('Limit value')}
          <input value={value} maxLength={500} onChange={(e) => enter(e.target.value)} />
        </label>
      )}
      <button type="button" disabled={rules.length >= 20} onClick={add}>
        {t('Add check')}
      </button>
      {rules.map((r, i) => (
        <p key={r.column + '-' + r.kind} style={{ overflowWrap: 'anywhere' }}>
          {r.column + 1} · {t(kinds[r.kind])} {r.value}{' '}
          <button
            type="button"
            aria-label={t('Remove check') + ' ' + (i + 1)}
            onClick={() => update(rules.filter((v) => v !== r))}
          >
            {t('Remove check')}
          </button>
        </p>
      ))}
      <p>
        Files include column names, the key and rule settings. Keep them private. Unique headings
        can be reordered. Older files require the original order.
      </p>
      {!!rules.length && (
        <button type="button" onClick={save}>
          {t('Download checks')}
        </button>
      )}
      <label>
        {t('Load checks')}
        <input
          type="file"
          accept=".json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void load(file);
            e.target.value = '';
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
