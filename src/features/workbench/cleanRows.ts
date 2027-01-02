import { correctionList } from './correctionList';
export type CleanOptions = {
  column: number;
  find: string;
  value: string;
  whole: boolean;
  pairs: string;
  unicode: boolean;
  onlyColumn: boolean;
  artifacts: boolean;
  trim: boolean;
  spaces: boolean;
  pad: boolean;
  empty: boolean;
  repeated: boolean;
  duplicates: boolean;
  fill: boolean;
};
export const defaults: CleanOptions = {
  column: 0,
  find: '',
  value: '',
  whole: true,
  pairs: '',
  unicode: false,
  onlyColumn: false,
  artifacts: false,
  trim: false,
  spaces: false,
  pad: false,
  empty: false,
  repeated: false,
  duplicates: false,
  fill: false,
};
const heading = (row: string[]) =>
  JSON.stringify(row.map((v) => v.trim().replace(/\s+/g, ' ').normalize().toLowerCase()));
export function cleanRows(rows: string[][], header: number, options: CleanOptions) {
  const o = options;
  const output = rows.slice(0, header);
  const changes: { index: number; before: string[]; after?: string[] }[] = [];
  const seen = new Set<string>();
  const width = rows.reduce((n, r) => Math.max(n, r.length), 0);
  if (width > 100 || rows.length > 8000 || rows.length * width > 50000)
    throw Error('Limit the preview to 8,000 rows, 100 columns and 50,000 cells.');
  const headings = o.repeated && header ? rows.map(heading) : [];
  const first = headings.slice(0, header);
  const pairs = correctionList(o.pairs, o.unicode);
  if (pairs.size && o.find)
    throw Error('Use either a correction list or a single search. Clear the other first.');
  let last = '',
    size = 0;
  for (let i = header; i < rows.length; i++) {
    const source = rows[i];
    if (
      o.repeated &&
      header &&
      rows[i + header - 1] &&
      headings[i] === headings[0] &&
      first.every((v, j) => headings[i + j] === v)
    ) {
      for (let j = 0; j < header; j++) changes.push({ index: i + j, before: rows[i + j] });
      i += header - 1;
      last = '';
      continue;
    }
    const row = source.map((raw, j) => {
      if (o.onlyColumn && j !== o.column) return raw;
      const v = o.unicode ? raw.normalize() : raw;
      const input = o.artifacts ? v.replace(/[\u00ad\u200b]/g, '') : v;
      const text = o.spaces ? input.replace(/[ \u00a0]+/g, ' ') : input;
      return o.trim ? text.trim() : text;
    });
    if (o.pad) while (row.length < width) row.push('');
    const cell = row[o.column];
    if (cell !== undefined && pairs.has(cell)) row[o.column] = pairs.get(cell)!;
    else if (o.find && cell !== undefined) {
      if (o.whole) {
        if (cell === o.find) row[o.column] = o.value;
      } else {
        const pieces = cell.split(o.find);
        if (cell.length + (pieces.length - 1) * (o.value.length - o.find.length) > 500000)
          throw Error('Shorten the replacement text.');
        row[o.column] = pieces.join(o.value);
      }
    }
    const blank = row.every((v) => !v.trim());
    if (blank) last = '';
    else if (o.fill && o.column < row.length) {
      if (row[o.column].trim()) last = row[o.column];
      else if (last) row[o.column] = last;
    }
    size += row.reduce((n, v) => n + v.length + 1, 0);
    if (size > 550000) throw Error('Reduce the resulting table to 500,000 characters.');
    const id = o.duplicates ? JSON.stringify(row) : '';
    if ((o.empty && blank) || (o.duplicates && seen.has(id))) {
      changes.push({ index: i, before: source });
      continue;
    }
    if (o.duplicates) seen.add(id);
    output.push(row);
    if (row.length !== source.length || row.some((v, j) => v !== source[j]))
      changes.push({ index: i, before: source, after: row });
  }
  return { output, changes, removed: rows.length - output.length };
}

// Apply exactly the rows shown in the preview, without running fill or
// de-duplication a second time after the user rejects a change.
export function reviewedRows(
  source: string[][],
  changes: ReturnType<typeof cleanRows>['changes'],
  skipped: ReadonlySet<number>,
) {
  const chosen = new Map(
    changes.filter((c) => !skipped.has(c.index)).map((c) => [c.index, c.after]),
  );
  const output: string[][] = [];
  let size = 0;
  source.forEach((row, index) => {
    const next = chosen.has(index) ? chosen.get(index) : row;
    if (next) {
      size += next.reduce((n, v) => n + v.length + 1, 0);
      output.push(next);
    }
  });
  return {
    output,
    chosen,
    affected: chosen.size,
    removed: source.length - output.length,
    tooLarge: size > 550000,
  };
}
