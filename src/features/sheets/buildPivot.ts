import { summarize } from './pivot';
import type { Book, Results } from './model';
import type { PivotSpec } from './pivotMetrics';
export function buildPivot(book: Book, spec: PivotSpec, results: Results, id?: string) {
  const source = book.sheets.find((s) => s.id === spec.source);
  if (!source)
    throw new Error('Pivot source missing. Restore the worksheet or detach the summary.');
  if (source.pivot) throw new Error('Detach this summary before using it as a pivot source.');
  const target = book.sheets.find((s) => s.id === id);
  if (id && !target?.pivot) throw new Error('The pivot is no longer linked.');
  const output = summarize(source, spec, results);
  let number = book.sheets.length + 1;
  while (book.sheets.some((s) => s.name.toLowerCase() === 'pivot ' + number)) number++;
  output.name = target?.name ?? 'Pivot ' + number;
  output.id = target?.id ?? output.id;
  output.pivot = spec;
  output.charts = target?.charts ?? [];
  output.protected = true;
  const next = {
    ...book,
    sheets: target ? book.sheets.map((s) => (s.id === id ? output : s)) : [...book.sheets, output],
  };
  if (
    next.sheets.length > 100 ||
    next.sheets.reduce((n, s) => n + Object.keys(s.cells).length, 0) > 200000 ||
    JSON.stringify(next).length > 30000000
  )
    throw new Error(
      'This pivot would exceed workbook limits. Reduce the source or number of groups.',
    );
  return output;
}
