import * as XLSX from 'xlsx';
import { unpack } from './archive';
import type { Format } from './types';
export interface JsonCell {
  type: XLSX.ExcelDataType;
  value?: string | number | boolean;
  formula?: string;
  format?: string;
}
export interface JsonBook {
  opendeskWorkbook: 1;
  sheets: { name: string; range: string; cells: Record<string, JsonCell>; merges: XLSX.Range[] }[];
}
export function inspectBook(book: XLSX.WorkBook) {
  if (!book.SheetNames.length || book.SheetNames.length > 100)
    throw new Error('Choose a workbook with 1–100 worksheets.');
  let total = 0;
  for (const name of book.SheetNames) {
    const ws = book.Sheets[name];
    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
    if (range.e.r > 49999 || range.e.c > 999)
      throw new Error('Workbook exceeds the 50,000-row / 1,000-column conversion limit.');
    for (const key of Object.keys(ws)) {
      if (!key.startsWith('!')) {
        if (++total > 200000)
          throw new Error('Workbook exceeds the 200,000-cell conversion limit.');
        const cell = ws[key] as XLSX.CellObject;
        if (cell.F)
          throw new Error(
            'Array formulas cannot be transferred reliably. Save a values-only source copy first.',
          );
      }
    }
  }
}
export function toJson(book: XLSX.WorkBook): JsonBook {
  return {
    opendeskWorkbook: 1,
    sheets: book.SheetNames.map((name) => {
      const ws = book.Sheets[name];
      const cells: Record<string, JsonCell> = {};
      for (const key of Object.keys(ws)) {
        if (key.startsWith('!')) continue;
        const c = ws[key] as XLSX.CellObject;
        if (c.t === 'z' && !c.f) continue;
        cells[key] = {
          type: c.t,
          value: c.v instanceof Date ? c.v.toISOString() : c.v,
          formula: c.f,
          format: typeof c.z === 'string' ? c.z : undefined,
        };
      }
      return { name, range: ws['!ref'] || 'A1', cells, merges: ws['!merges'] || [] };
    }),
  };
}
export function fromJson(value: unknown): XLSX.WorkBook {
  const book = XLSX.utils.book_new();
  if (typeof value === 'object' && value !== null && 'opendeskWorkbook' in value) {
    const data = value as JsonBook;
    if (data.opendeskWorkbook !== 1 || !Array.isArray(data.sheets))
      throw new Error('Invalid workbook JSON schema.');
    for (const sheet of data.sheets) {
      const ws: XLSX.WorkSheet = { '!ref': sheet.range, '!merges': sheet.merges };
      for (const [key, c] of Object.entries(sheet.cells)) {
        if (
          !/^[A-Z]{1,3}[1-9]\d{0,5}$/.test(key) ||
          !['b', 'n', 'e', 's', 'd', 'z'].includes(c.type)
        )
          throw new Error('Invalid JSON cell address or type.');
        ws[key] = {
          t: c.type,
          v: c.type === 'd' ? new Date(String(c.value)) : c.value,
          f: c.formula,
          z: c.format,
        };
      }
      XLSX.utils.book_append_sheet(book, ws, sheet.name);
    }
    return book;
  }
  if (!Array.isArray(value))
    throw new Error(
      'For spreadsheet conversion, JSON must be an array of rows/objects or an OpenDesk workbook JSON export.',
    );
  const primitive = (v: unknown) =>
    v === null || typeof v === 'string' || typeof v === 'boolean' || typeof v === 'number';
  if (value.every((row) => Array.isArray(row) && row.every(primitive))) {
    XLSX.utils.book_append_sheet(
      book,
      XLSX.utils.aoa_to_sheet(value as (string | number | boolean | null)[][]),
      'Sheet1',
    );
    return book;
  }
  if (
    value.every(
      (row) =>
        row &&
        typeof row === 'object' &&
        !Array.isArray(row) &&
        Object.values(row).every(primitive),
    )
  ) {
    XLSX.utils.book_append_sheet(
      book,
      XLSX.utils.json_to_sheet(value as Record<string, string | number | boolean | null>[]),
      'Sheet1',
    );
    return book;
  }
  throw new Error(
    'Nested JSON values cannot be represented as spreadsheet cells. Use JSON → XML instead.',
  );
}
export function readBook(
  data: ArrayBuffer,
  format: Format,
  cellStyles = false,
  prepare?: (book: XLSX.WorkBook) => void,
) {
  if (format === 'json')
    return fromJson(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data)) as unknown);
  if (format === 'xlsx' || format === 'ods') {
    const entries = unpack(data, 4000, 100_000_000);
    if (
      (format === 'xlsx' && !entries['xl/workbook.xml']) ||
      (format === 'ods' && !entries['content.xml'])
    )
      throw new Error('The file is not a valid ' + format.toUpperCase() + ' workbook.');
  }
  if (format === 'xls') {
    const head = new Uint8Array(data, 0, Math.min(8, data.byteLength));
    if (Array.from(head).join(',') !== '208,207,17,224,161,177,26,225')
      throw new Error('This is not a binary XLS workbook. Select the actual source format.');
  }
  const input = ['csv', 'tsv'].includes(format)
    ? new TextDecoder('utf-8', { fatal: true }).decode(data)
    : new Uint8Array(data);
  const book = XLSX.read(input, {
    type: typeof input === 'string' ? 'string' : 'array',
    cellStyles,
    cellDates: true,
    cellNF: true,
    cellFormula: true,
    raw: typeof input === 'string',
    FS: format === 'tsv' ? '\t' : undefined,
  });
  prepare?.(book);
  inspectBook(book);
  return book;
}
export function compareBooks(before: XLSX.WorkBook, after: XLSX.WorkBook) {
  if (before.SheetNames.join('\0') !== after.SheetNames.join('\0'))
    throw new Error('Output validation failed: worksheet names changed.');
  for (const name of before.SheetNames) {
    const a = before.Sheets[name],
      b = after.Sheets[name];
    for (const key of Object.keys(a)) {
      if (key.startsWith('!')) continue;
      const x = a[key] as XLSX.CellObject,
        y = b[key] as XLSX.CellObject | undefined;
      if (x.t === 'z' && !x.f) continue;
      if (!y) throw new Error('Output format would discard cells. Choose XLSX or typed JSON.');
      if (x.f && x.f !== y.f)
        throw new Error(
          'This destination cannot preserve these formulas. Choose XLSX or typed JSON.',
        );
      const xv = x.v instanceof Date ? x.v.getTime() : x.v,
        yv = y.v instanceof Date ? y.v.getTime() : y.v;
      if (
        xv !== yv &&
        !(typeof xv === 'number' && typeof yv === 'number' && Math.abs(xv - yv) < 0.001) &&
        !(xv === undefined && x.f)
      )
        throw new Error('Output validation found changed cell values. Choose another format.');
    }
    if (JSON.stringify(a['!merges'] || []) !== JSON.stringify(b['!merges'] || []))
      throw new Error('The destination did not preserve merged cells.');
  }
}
