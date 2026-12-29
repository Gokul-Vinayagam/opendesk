import { putFile, type StoredFile } from '../../lib/storage';
import { utils } from 'xlsx';
import { sheetsType } from './gallery';
export { sheetsType };
export type Value = string | number | boolean;
export interface Style {
  font?: string;
  vertical?: 'top' | 'center' | 'bottom';
  strike?: boolean;
  rotation?: number;
  indent?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string;
  background?: string;
  align?: 'left' | 'center' | 'right';
  format?: string;
  wrap?: boolean;
  border?: boolean;
  size?: number;
}
export interface Cell {
  picture?: string;
  link?: string;
  unlocked?: boolean;
  input: string;
  style?: Style;
  comment?: string;
  spark?: string;
}
export interface Rule {
  range: string;
  kind: 'number' | 'list' | 'date';
  whole?: boolean;
  min?: number;
  max?: number;
  values?: string[];
}
export interface Condition {
  range: string;
  operator: 'greater' | 'less' | 'equal';
  value: string;
  color: string;
}
export interface Chart {
  id: string;
  title: string;
  range: string;
  kind: string;
}
export interface Sheet {
  paper?: import('./desk/properties').Paper;
  groups?: { range: string; hidden: boolean }[];
  attachments?: { name: string; id: string }[];
  pivot?: import('./pivot').PivotSpec;
  id: string;
  name: string;
  cells: Record<string, Cell>;
  rows: number;
  cols: number;
  widths: Record<string, number>;
  merges: string[];
  freeze: number;
  freezeCols: number;
  filters: Record<string, string>;
  rules: Rule[];
  conditions: Condition[];
  charts: Chart[];
  protected: boolean;
  printArea: string;
  landscape: boolean;
}
export interface Book {
  structureLocked?: boolean;
  importWarnings?: string[];
  version: 1;
  id: string;
  name: string;
  sheets: Sheet[];
  names: Record<string, { sheet: string; range: string }>;
}
export type Results = Record<string, Record<string, Value>>;
export const address = (row: number, col: number) => utils.encode_cell({ r: row, c: col });
export const position = (ref: string) => utils.decode_cell(ref.replaceAll('$', ''));
export function rangeOf(ref: string) {
  if (!/^[A-Z]{1,3}[1-9]\d{0,4}(:[A-Z]{1,3}[1-9]\d{0,4})?$/.test(ref.toUpperCase()))
    throw new Error('Use a cell or range such as A1:C20.');
  const range = utils.decode_range(ref.toUpperCase());
  if (range.e.r >= 50000 || range.e.c >= 1000 || range.s.r > range.e.r || range.s.c > range.e.c)
    throw new Error('Range exceeds 50,000 rows / 1,000 columns.');
  return range;
}
export function addresses(ref: string, limit = 200000) {
  const { s, e } = rangeOf(ref);
  if ((e.r - s.r + 1) * (e.c - s.c + 1) > limit)
    throw new Error('Selection exceeds the 200,000-cell limit.');
  const keys: string[] = [];
  for (let r = s.r; r <= e.r; r++) for (let c = s.c; c <= e.c; c++) keys.push(address(r, c));
  return keys;
}
export function blankSheet(name = 'Sheet1'): Sheet {
  return {
    id: crypto.randomUUID(),
    name,
    cells: {},
    rows: 100,
    cols: 26,
    widths: {},
    merges: [],
    freeze: 0,
    freezeCols: 0,
    filters: {},
    rules: [],
    conditions: [],
    charts: [],
    protected: false,
    printArea: '',
    landscape: false,
  };
}
export function blankBook(name = 'Untitled workbook'): Book {
  return { version: 1, id: crypto.randomUUID(), name, sheets: [blankSheet()], names: {} };
}
export function extent(sheet: Sheet) {
  let r = 0,
    c = 0;
  for (const key of Object.keys(sheet.cells)) {
    const p = position(key);
    r = Math.max(r, p.r);
    c = Math.max(c, p.c);
  }
  return { r, c };
}
export async function saveBook(book: Book, previous?: StoredFile) {
  const blob = new Blob([JSON.stringify(book)], { type: sheetsType });
  const file: StoredFile = {
    id: book.id,
    name: book.name + '.opensheet',
    type: sheetsType,
    blob,
    size: blob.size,
    revision: crypto.randomUUID(),
    starred: previous?.starred ?? false,
    updatedAt: Date.now(),
  };
  await putFile(file, previous);
  return file;
}
export function scalar(input: string): Value {
  if (input.startsWith("'")) return input.slice(1);
  if (/^(true|false)$/i.test(input)) return input.toLowerCase() === 'true';
  if (input.trim() !== '' && /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(input.trim()))
    return Number(input);
  return input;
}

export function uniqueSheetName(book: Book, prefix = 'Sheet') {
  let n = 1;
  while (book.sheets.some((s) => s.name.toLowerCase() === (prefix + n).toLowerCase())) n++;
  return prefix + n;
}
