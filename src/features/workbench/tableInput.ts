import type { Book, Results } from '../sheets/model';
import { incomingRows } from './incoming';
export type TableAction = {
  keep?: boolean;
  label: string;
  apply: (rows: string[][], changes?: ReadonlyMap<number, string[] | undefined>) => void;
};
export type TableInput = { raw: string; csv: boolean };
export function asTabs(rows: string[][], max = 500000) {
  if (rows.some((row) => row.some((v) => /[\t\r\n]/.test(v))))
    throw Error('Remove embedded tabs and line breaks before using these rows.');
  const value = rows.map((r) => r.join('\t')).join('\n');
  if (value.length > max) throw Error('Use up to ' + max.toLocaleString() + ' characters.');
  return value;
}
export async function tableInput(
  file: Blob,
  name: string,
  index: number,
  range: string,
  signal: AbortSignal,
): Promise<TableInput> {
  if (/\.(csv|tsv)$/i.test(name)) {
    if (file.size > 2000000) throw Error('Choose a UTF-8 table up to 2 MB.');
    const raw = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()),
      csv = /\.csv$/i.test(name);
    if (!raw.trim() || raw.length > 500000)
      throw Error('Choose a table of up to 500,000 characters.');
    const rows = incomingRows(raw, csv);
    if (
      rows.length > 8000 ||
      rows.some((r) => r.length !== rows[0].length) ||
      rows[0].length > 100 ||
      rows.length * rows[0].length > 50000
    )
      throw Error('Use equal row lengths up to 8,000 rows, 100 columns and 50,000 cells.');
    return { raw, csv };
  }
  if (!/\.(xlsx|opensheet)$/i.test(name) || file.size > 30000000)
    throw Error('Choose a workbook up to 30 MB or a CSV or TSV file.');
  const { sheetTask } = await import('../sheets/client');
  const { address, rangeOf } = await import('../sheets/model');
  const { s, e } = rangeOf(range.trim().toUpperCase());
  const width = e.c - s.c + 1,
    height = e.r - s.r + 1;
  if (width > 100 || height > 8000 || width * height > 50000)
    throw Error('Choose a smaller range up to 50,000 cells.');
  const book = await sheetTask<Book>(
    { mode: 'import', name, data: await file.arrayBuffer() },
    signal,
  );
  const sheet = book.sheets[index - 1];
  if (!sheet) throw Error('Choose a worksheet from 1 to ' + book.sheets.length + '.');
  const { values } = await sheetTask<{ values: Results }>({ mode: 'calculate', book }, signal);
  const rows = Array.from({ length: height }, (_, i) =>
    Array.from({ length: width }, (_, j) => {
      const cell = address(s.r + i, s.c + j),
        value = String(values[sheet.id][cell] ?? '');
      if (value.startsWith('#') && sheet.cells[cell]?.input.startsWith('='))
        throw Error('Check formula at ' + cell + '.');
      return value;
    }),
  );
  return { raw: asTabs(rows), csv: false };
}
