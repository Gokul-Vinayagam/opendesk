import { summarize } from './pivot';
import {
  address,
  blankSheet,
  position,
  rangeOf,
  uniqueSheetName,
  scalar,
  type Book,
  type Value,
  type Results,
} from './model';
type Row = { index: number; column: Value };
export class PivotTrace {
  private groups = new WeakMap<object, Row[]>();
  private all: Row[] = [];
  private target;
  indices: number[] = [];
  constructor(ref: string) {
    this.target = position(ref);
  }
  private rows(group: object) {
    let rows = this.groups.get(group);
    if (!rows) {
      rows = [];
      this.groups.set(group, rows);
    }
    return rows;
  }
  record(group: object, index: number, column: Value, root = false) {
    const item = { index, column };
    this.rows(group).push(item);
    if (root) this.all.push(item);
  }
  combine(other: object, group: object) {
    for (const row of this.rows(group)) this.rows(other).push(row);
  }
  take(row: number, columns: { label: Value }[], group?: object) {
    if (row !== this.target.r) return;
    const col = columns[this.target.c - 1];
    const records = group ? this.rows(group) : this.all;
    this.indices = records
      .filter((record) => !col || record.column === col.label)
      .map((r) => r.index)
      .sort((a, b) => a - b);
  }
}
function traceSource(book: Book, sheetId: string, cell: string, results: Results) {
  const pivot = book.sheets.find((s) => s.id === sheetId),
    spec = pivot?.pivot,
    source = book.sheets.find((s) => s.id === spec?.source);
  if (!pivot || !spec || !source || source.pivot || source.protected || book.structureLocked)
    throw Error('Choose a linked pivot with an unlocked source and workbook.');
  const { s, e } = rangeOf(spec.range),
    target = rangeOf(cell);
  if (cell.includes(':') || !target.s.c || !target.s.r || !pivot.cells[cell])
    throw Error('Select one populated pivot value or total.');
  const trace = new PivotTrace(cell);
  const fresh = summarize(source, spec, results, trace);
  if (
    Object.keys(fresh.cells).length !== Object.keys(pivot.cells).length ||
    Object.entries(fresh.cells).some(([key, c]) => c.input !== pivot.cells[key]?.input)
  )
    throw Error('The summary changed. Refresh the pivot before inspecting rows.');
  const indices = [s.r, ...trace.indices],
    width = e.c - s.c + 1;
  if (indices.length < 2) throw Error('No matching records.');
  return { indices, width, s, source };
}
export function reviewPivot(book: Book, sheetId: string, cell: string, results: Results) {
  const { indices, width, s, source } = traceSource(book, sheetId, cell, results);
  if (width >= 100 || indices.length > 8000 || (width + 1) * indices.length > 50000)
    throw Error('Review up to 8,000 rows and 50,000 cells including the source row numbers.');
  return indices.map((r, i) => [
    i ? String(r + 1) : 'Source row',
    ...Array.from({ length: width }, (_, j) =>
      String(results[source.id][address(r, s.c + j)] ?? ''),
    ),
  ]);
}
export function drillRows(book: Book, sheetId: string, cell: string, results: Results) {
  const { indices, width, s, source } = traceSource(book, sheetId, cell, results);
  if (
    indices.length < 2 ||
    width >= 1000 ||
    book.sheets.length >= 100 ||
    indices.length * (width + 1) +
      book.sheets.reduce((n, s) => n + Object.keys(s.cells).length, 0) >
      200000
  )
    throw Error('Too many source cells or no matches. Narrow the pivot range.');
  const detail = blankSheet(uniqueSheetName(book, 'Detail '));
  detail.rows = Math.max(detail.rows, indices.length);
  detail.cols = Math.max(detail.cols, width + 1);
  detail.freeze = 1;
  detail.freezeCols = 1;
  indices.forEach((r, i) => {
    detail.cells[address(i, 0)] = {
      input: i ? String(r + 1) : 'Source row',
      style: { bold: true },
    };
    for (let j = 0; j < width; j++) {
      const key = address(r, s.c + j),
        v = results[source.id][key] ?? '';
      if (v === '') continue;
      const input =
        typeof v === 'string' && (/^[=']/.test(v) || typeof scalar(v) !== 'string')
          ? "'" + v
          : String(v);
      const format = source.cells[key]?.style?.format;
      if (input.length > 32767) throw Error('A source cell is too long to copy.');
      detail.cells[address(i, j + 1)] = { input, style: { bold: !i, format } };
    }
  });
  if (JSON.stringify({ ...book, sheets: [...book.sheets, detail] }).length > 30000000)
    throw Error('The copied rows exceed the workbook size limit.');
  return detail;
}
