import {
  address,
  addresses,
  rangeOf,
  position,
  scalar,
  type Book,
  type Sheet,
  type Cell,
  type Results,
} from './model';
export function allowed(sheet: Sheet, ref: string, input: string) {
  if (sheet.protected) throw new Error('This sheet is protected. Unprotect it before editing.');
  if (input.length > 32767) throw new Error('Cell text is limited to 32,767 characters.');
  for (const rule of sheet.rules) {
    const p = position(ref),
      { s, e } = rangeOf(rule.range);
    if (!input || p.r < s.r || p.r > e.r || p.c < s.c || p.c > e.c) continue;
    if (input.startsWith('='))
      throw new Error('Enter a value in validated cells; formulas cannot bypass validation.');
    const value = scalar(input);
    if (rule.kind === 'list' && !rule.values?.includes(String(value)))
      throw new Error('Choose a listed value: ' + rule.values?.join(', '));
    if (
      rule.kind === 'date' &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(input) ||
        Number.isNaN(Date.parse(input)) ||
        new Date(input).toISOString().slice(0, 10) !== input)
    )
      throw new Error('Enter a date as YYYY-MM-DD.');
    if (
      rule.kind === 'number' &&
      (typeof value !== 'number' ||
        (rule.min !== undefined && value < rule.min) ||
        (rule.max !== undefined && value > rule.max))
    )
      throw new Error('Value is outside the allowed numeric range.');
  }
}
export function setCells(sheet: Sheet, changes: Record<string, string>): Sheet {
  for (const [key, value] of Object.entries(changes)) {
    rangeOf(key);
    allowed(sheet, key, value);
  }
  const cells = { ...sheet.cells };
  let rows = sheet.rows,
    cols = sheet.cols;
  for (const [key, input] of Object.entries(changes)) {
    cells[key] = { ...cells[key], input };
    const p = position(key);
    rows = Math.max(rows, p.r + 1);
    cols = Math.max(cols, p.c + 1);
  }
  if (Object.keys(cells).length > 200000) throw new Error('Sheet exceeds 200,000 stored cells.');
  return { ...sheet, cells, rows, cols };
}
export function shiftFormula(input: string, dr: number, dc: number) {
  if (!input.startsWith('=')) return input;
  return input
    .split(/("(?:[^"]|"")*")/g)
    .map((part, i) =>
      i % 2
        ? part
        : part.replace(
            /(?<![A-Z0-9_])([$]?)([A-Z]{1,3})([$]?)([1-9]\d*)(?![A-Z0-9_(])/g,
            (_all, a: string, c: string, b: string, r: string) => {
              const p = position(c + r);
              const row = b ? p.r : p.r + dr,
                col = a ? p.c : p.c + dc;
              return row < 0 || col < 0 || row >= 50000 || col >= 1000
                ? '#REF!'
                : a + address(0, col).slice(0, -1) + b + (row + 1);
            },
          ),
    )
    .join('');
}
export function fillRange(sheet: Sheet, range: string, direction: 'down' | 'right') {
  const { s } = rangeOf(range),
    changes: Record<string, string> = {};
  for (const ref of addresses(range)) {
    const p = position(ref);
    const source = direction === 'down' ? address(s.r, p.c) : address(p.r, s.c);
    changes[ref] = shiftFormula(
      sheet.cells[source]?.input ?? '',
      p.r - (direction === 'down' ? s.r : p.r),
      p.c - (direction === 'right' ? s.c : p.c),
    );
  }
  return setCells(sheet, changes);
}
export function pasteCells(sheet: Sheet, start: string, rows: string[][]) {
  const { r, c } = position(start),
    changes: Record<string, string> = {};
  if (rows.length * Math.max(0, ...rows.map((row) => row.length)) > 200000)
    throw new Error('Paste exceeds 200,000 cells.');
  rows.forEach((row, i) =>
    row.forEach((input, j) => {
      changes[address(r + i, c + j)] = input;
    }),
  );
  return setCells(sheet, changes);
}
export function sortedSheet(
  sheet: Sheet,
  range: string,
  column: number,
  descending: boolean,
  results: Results,
) {
  if (sheet.protected) throw new Error('Unprotect this sheet first.');
  const { s, e } = rangeOf(range);
  if (column < s.c || column > e.c) throw new Error('Sort column must be in the selected range.');
  if (sheet.merges.some((m) => addresses(m).some((a) => addresses(range).includes(a))))
    throw new Error('Unmerge selected cells before sorting.');
  const rows = Array.from({ length: e.r - s.r + 1 }, (_, i) => s.r + i);
  rows.sort((a, b) => {
    const x = results[sheet.id]?.[address(a, column)] ?? '',
      y = results[sheet.id]?.[address(b, column)] ?? '';
    return (
      (typeof x === 'number' && typeof y === 'number'
        ? x - y
        : String(x).localeCompare(String(y), undefined, { numeric: true })) * (descending ? -1 : 1)
    );
  });
  const cells = { ...sheet.cells };
  rows.forEach((from, i) => {
    for (let c = s.c; c <= e.c; c++) {
      const to = address(s.r + i, c),
        cell = sheet.cells[address(from, c)];
      if (cell) cells[to] = { ...cell, input: shiftFormula(cell.input, s.r + i - from, 0) };
      else delete cells[to];
    }
  });
  return { ...sheet, cells };
}
export function renameSheet(book: Book, id: string, name: string) {
  if (
    !name.trim() ||
    name.length > 31 ||
    /[\\/?:*[\]]/.test(name) ||
    book.sheets.some((s) => s.id !== id && s.name.toLowerCase() === name.toLowerCase())
  )
    throw new Error('Use a unique sheet name of 1–31 characters, without / \\ ? : * [ ].');
  const old = book.sheets.find((s) => s.id === id)!.name;
  const quoted = "'" + old.replaceAll("'", "''") + "'!";
  const replacement = "'" + name.replaceAll("'", "''") + "'!";
  return {
    ...book,
    sheets: book.sheets.map((s) => ({
      ...s,
      name: s.id === id ? name : s.name,
      cells: Object.fromEntries(
        Object.entries(s.cells).map(([k, c]) => [
          k,
          {
            ...c,
            input: c.input.startsWith('=')
              ? c.input
                  .split(/("(?:[^"]|"")*")/g)
                  .map((part, i) =>
                    i % 2
                      ? part
                      : part
                          .replaceAll(quoted, replacement)
                          .replace(
                            new RegExp(
                              '(?<![A-Za-z0-9_\x27])' +
                                old.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
                                '!',
                              'g',
                            ),
                            replacement,
                          ),
                  )
                  .join('')
              : c.input,
          },
        ]),
      ),
    })),
  };
}
export function changeCells(sheet: Sheet, refs: string[], update: (cell: Cell) => Cell) {
  if (sheet.protected) throw new Error('Unprotect this sheet first.');
  const cells = { ...sheet.cells };
  for (const ref of refs) cells[ref] = update(cells[ref] ?? { input: '' });
  return { ...sheet, cells };
}
