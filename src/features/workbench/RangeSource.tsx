import { useState, useRef, useEffect } from 'react';
import { getFile, type FileInfo } from '../../lib/storage';
import type { Results } from '../sheets/model';
export default function RangeSource({
  list,
  apply,
}: {
  list: FileInfo[];
  apply: (value: string) => void;
}) {
  const [id, pick] = useState(''),
    [number, choose] = useState(1),
    [range, area] = useState('A1:B3'),
    [msg, say] = useState(''),
    [busy, lock] = useState(false);
  const current = useRef<AbortController>();
  useEffect(() => () => current.current?.abort(), []);
  const sources = list.filter((f) => /\.opensheet$/i.test(f.name));
  if (!sources.length) return null;
  async function read() {
    const ctrl = new AbortController();
    current.current = ctrl;
    lock(true);
    say('Reading the saved workbook…');
    try {
      const file = await getFile(id);
      if (!file || file.size > 30000000) throw Error('Choose a saved workbook up to 30 MB.');
      const { rangeOf, address } = await import('../sheets/model');
      const { readNative } = await import('../sheets/validate');
      const { sheetTask } = await import('../sheets/client');
      const { s, e } = rangeOf(range.toUpperCase().trim());
      if (e.r - s.r < 1 || e.r - s.r > 50 || e.c - s.c >= 100)
        throw Error('Include column headings and up to 50 records and 100 columns.');
      const book = readNative(await file.blob.text()),
        sheet = book.sheets[number - 1];
      if (!sheet)
        throw Error(
          'This workbook has ' + book.sheets.length + ' worksheets. Check the worksheet number.',
        );
      const { values } = await sheetTask<{ values: Results }>(
        { mode: 'calculate', book },
        ctrl.signal,
      );
      const rows: string[] = [];
      for (let r = s.r; r <= e.r; r++) {
        const cells: string[] = [];
        for (let c = s.c; c <= e.c; c++) {
          const key = address(r, c),
            v = String(values[sheet.id][key] ?? '');
          if (
            /[\r\n\t]/.test(v) ||
            v.length > 500 ||
            (/^#/.test(v) && sheet.cells[key]?.input.startsWith('='))
          )
            throw Error('Check line breaks, length or formula errors at ' + key + '.');
          cells.push(v);
        }
        rows.push(cells.join('\t'));
      }
      const result = rows.join('\n');
      if (result.length > 200000) throw Error('Choose a smaller range.');
      ctrl.signal.throwIfAborted();
      apply(result);
      say(
        sheet.name + ' · ' + (rows.length - 1) + ' records copied. Check dates and number formats.',
      );
    } catch (e) {
      say(
        ctrl.signal.aborted ? 'Stopped.' : e instanceof Error ? e.message : 'Check the workbook.',
      );
    } finally {
      lock(false);
    }
  }
  return (
    <details>
      <summary>Read a saved workbook range</summary>
      <p>Use calculated values from a saved sheet. This replaces the table below.</p>
      <fieldset disabled={busy}>
        <label>
          Records workbook
          <select value={id} onChange={(e) => pick(e.target.value)}>
            <option value="">Choose a workbook</option>
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Worksheet number
          <input
            type="number"
            min={1}
            max={100}
            value={number}
            onChange={(e) => choose(+e.target.value)}
          />
        </label>
        <label>
          Records range
          <input value={range} maxLength={32} onChange={(e) => area(e.target.value)} />
        </label>
        <button disabled={!id} onClick={() => void read()}>
          Load records
        </button>
      </fieldset>
      {busy && <button onClick={() => current.current?.abort()}>Stop reading</button>}
      <p role="status">{msg}</p>
    </details>
  );
}
