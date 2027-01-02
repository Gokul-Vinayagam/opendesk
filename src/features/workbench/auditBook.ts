import { utils, write } from 'xlsx';
import { partitionRows } from './audit';
import { kinds, type Rule } from './columnChecks';

export type Report = {
  rows: string[][];
  header: number;
  offset: number;
  names: string[];
  column: number;
  rules: Rule[];
};

export function reviewBook({ rows, header, offset, names, column, rules }: Report) {
  if (rows.length > 25000 || names.length > 100 || rows.length * names.length > 100000)
    throw Error('Review up to 25,000 rows, 100 columns and 100,000 cells per workbook.');
  const { held, issues } = partitionRows(rows, column, header, offset, rules);
  const book = utils.book_new();
  const insert = (title: string, values: (string | number)[][]) => {
    const widths = values[0].map(() => 12);
    for (const row of values)
      row.forEach((v, i) => {
        if (typeof v === 'string' && v.length > 32767)
          throw Error('A value is too long for Excel. Shorten it or use CSV.');
        widths[i] = Math.max(widths[i], Math.min(String(v).length + 3, 60));
      });
    // Keep all source values as literal strings, including leading zeros and "=".
    const sheet = utils.aoa_to_sheet(values);
    sheet['!cols'] = widths.map((wch) => ({ wch }));
    if (values.length > 1) sheet['!autofilter'] = { ref: sheet['!ref']! };
    utils.book_append_sheet(book, sheet, title);
  };
  const notes = new Map(issues.map((issue) => [issue.row, issue.issue]));
  const summary: (string | number)[][] = [['Row', 'Status', 'Reason']];
  const passing = [names],
    excluded = [names];
  for (let i = header; i < rows.length; i++) {
    const line = offset + i + 1,
      skip = held.has(line),
      group = skip ? excluded : passing;
    group.push(rows[i]);
    summary.push([
      line,
      skip ? 'Excluded' : 'Passing',
      notes.get(line) ?? (skip ? 'First occurrence of a repeated key or unique value' : ''),
    ]);
  }
  insert('Review', summary);
  insert('Passing', passing);
  insert('Excluded', excluded);
  insert('Checks', [
    ['Column', 'Heading', 'Check', 'Setting'],
    [column + 1, names[column], 'Key', 'Required and unique'],
    ...rules.map((r) => [r.column + 1, names[r.column], kinds[r.kind], r.value]),
  ]);
  return write(book, { bookType: 'xlsx', type: 'array', compression: true }) as ArrayBuffer;
}
