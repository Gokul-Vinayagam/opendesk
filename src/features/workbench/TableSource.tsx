import { useState, useEffect, useRef } from 'react';
import { listCards, getFile, type FileInfo } from '../../lib/storage';
import { useWords } from '../../lib/locale';
import { tableInput, type TableInput } from './tableInput';
export default function TableSource({ load }: { load: (v: TableInput) => void }) {
  const t = useWords(),
    [cards, set] = useState<FileInfo[]>([]),
    [id, choose] = useState(''),
    [file, pick] = useState<File>(),
    [sheet, select] = useState(1),
    [range, area] = useState('A1:B3'),
    [busy, lock] = useState(false),
    [msg, say] = useState('');
  const current = useRef<AbortController>(),
    input = useRef<HTMLInputElement>(null);
  useEffect(() => () => current.current?.abort(), []);
  const name = file?.name ?? cards.find((c) => c.id === id)?.name;
  async function read() {
    if (!name) return;
    const c = new AbortController();
    current.current = c;
    lock(true);
    say('');
    try {
      const blob = file ?? (await getFile(id))?.blob;
      if (!blob) throw Error('Choose the file again.');
      const value = await tableInput(blob, name, sheet, range, c.signal);
      c.signal.throwIfAborted();
      load(value);
      say('Loaded ' + name + '. Review the values below.');
    } catch (e) {
      say(
        c.signal.aborted ? 'Stopped.' : e instanceof Error ? e.message : 'Cannot open this table.',
      );
    } finally {
      lock(false);
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open)
          void listCards()
            .then((rows) => set(rows.filter((f) => /\.(csv|tsv|xlsx|opensheet)$/i.test(f.name))))
            .catch(() => say('Cannot load saved files.'));
      }}
    >
      <summary>{t('Load a table')}</summary>
      <p>
        Read UTF-8 CSV, TSV or calculated values from a workbook. This replaces the input below.
        Check dates, leading zeros and hidden rows before using the data.
      </p>
      <fieldset disabled={busy}>
        <label>
          {t('Table file')}
          <input
            ref={input}
            type="file"
            accept=".csv,.tsv,.xlsx,.opensheet"
            onChange={(e) => {
              choose('');
              pick(e.target.files?.[0]);
              say('');
            }}
          />
        </label>
        {!!cards.length && (
          <label>
            {t('Saved table')}
            <select
              aria-label={t('Saved table')}
              value={id}
              onChange={(e) => {
                if (input.current) input.current.value = '';
                pick(undefined);
                choose(e.target.value);
                say('');
              }}
            >
              <option value="">—</option>
              {cards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {name && /\.(xlsx|opensheet)$/i.test(name) && (
          <>
            <label>
              {t('Worksheet number')}
              <input
                type="number"
                min={1}
                value={sheet}
                onChange={(e) => select(+e.target.value)}
              />
            </label>
            <label>
              {t('Cell range')}
              <input value={range} maxLength={32} onChange={(e) => area(e.target.value)} />
            </label>
          </>
        )}
        <button type="button" disabled={!name} onClick={() => void read()}>
          {t('Use table values')}
        </button>
      </fieldset>
      {busy && (
        <button type="button" onClick={() => current.current?.abort()}>
          Stop reading
        </button>
      )}
      {msg && <p role="status">{msg}</p>}
    </details>
  );
}
