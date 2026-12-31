import { arrayNames, arrayFormula, spill } from './arrays';
import { modern } from './modern';
import Parser from 'fast-formula-parser';
import * as formulas from '@formulajs/formulajs';
import {
  address,
  position,
  rangeOf,
  extent,
  scalar,
  type Book,
  type Value,
  type Results,
} from './model';
const supported = new Set(new Parser().supportedFunctions());
const added: Record<string, (...args: unknown[]) => unknown> = {};
function collect(value: unknown, prefix = '') {
  if (typeof value === 'function' && prefix && !supported.has(prefix)) {
    const fn = value as (...args: unknown[]) => unknown;
    added[prefix] = (...args) => {
      const result = fn(
        ...args.map((arg) => (arg && typeof arg === 'object' && 'value' in arg ? arg.value : arg)),
      );
      if (result instanceof Error) throw new Parser.FormulaError(result.message);
      return result instanceof Date
        ? (result.getTime() - Date.UTC(1899, 11, 30)) / 86400000
        : result;
    };
  }
  if (value && (typeof value === 'object' || typeof value === 'function'))
    for (const [key, item] of Object.entries(value))
      if (/^[A-Z][A-Z0-9_]*$/.test(key)) collect(item, prefix ? prefix + '.' + key : key);
}
collect(formulas);
for (const [key, execute] of Object.entries(modern))
  added[key] = (...args) =>
    execute(
      ...args.map((arg) => (arg && typeof arg === 'object' && 'value' in arg ? arg.value : arg)),
    );
const blocked = ['WEBSERVICE', 'HYPERLINK', 'RTD', 'FILTERXML', 'IMAGE', 'IMPORTXML', 'IMPORTDATA'];
for (const name of blocked)
  added[name] = () => {
    throw Parser.FormulaError.NAME;
  };
export const functionNames = [...new Set([...arrayNames, ...[...supported], ...Object.keys(added)])]
  .filter((n) => !blocked.includes(n))
  .sort();
export function calculate(
  book: Book,
  register?: (id: string, key: string, height: number, width: number) => void,
): Results {
  let remaining = 200000;
  const charge = (n: number) => {
    remaining -= n;
    if (remaining < 0 || n > 50000) throw Error('#LIMIT!');
  };
  const arrays = new Map<string, Value[][]>();
  const bounds = new Map(book.sheets.map((s) => [s, extent(s)]));
  const results: Results = Object.fromEntries(book.sheets.map((s) => [s.id, {}]));
  const visiting = new Set<string>(),
    parsers: Parser[] = [];
  let depth = 0,
    reads = 0;
  const byName = new Map(book.sheets.map((s) => [s.name, s]));
  const folded = new Map(book.sheets.map((s) => [s.name.toLowerCase(), s]));
  const find = (name?: string) =>
    name === undefined ? undefined : (byName.get(name) ?? folded.get(name.toLowerCase()));
  const get = (name: string | undefined, r: number, c: number): Value => {
    const sheet = find(name);
    if (!sheet || r < 1 || c < 1 || r > 50000 || c > 1000) throw Parser.FormulaError.REF;
    if (++reads > 2_000_000) throw new Error('Calculation exceeds the 2 million-reference limit.');
    const key = address(r - 1, c - 1),
      id = sheet.id + '!' + key;
    if (Object.hasOwn(results[sheet.id], key)) return results[sheet.id][key];
    const input = sheet.cells[key]?.input ?? '';
    if (!input.startsWith('=')) return scalar(input);
    if (visiting.has(id)) throw new Parser.FormulaError('#CYCLE!');
    if (depth > 128) throw new Parser.FormulaError('#DEPTH!');
    visiting.add(id);
    let value: unknown;
    try {
      if (/[[\]]/.test(input) || input.length > 8192)
        throw new Parser.FormulaError('#UNSUPPORTED!');
      const parser =
        parsers[depth] ??
        (parsers[depth] = new Parser({
          functions: added,
          onCell: (ref) => {
            const v = get(ref.sheet, ref.row, ref.col);
            if (
              typeof v === 'string' &&
              /^#(REF|DIV\/0|VALUE|SPILL|CALC|LIMIT|NAME\?|N\/A|CYCLE|NUM|DEPTH|UNSUPPORTED)/.test(
                v,
              )
            )
              throw new Parser.FormulaError(v);
            return v === '' ? null : v;
          },
          onRange: (ref) => {
            const s = find(ref.sheet);
            if (!s) throw Parser.FormulaError.REF;
            const end = bounds.get(s)!;
            const bottom = ref.to.row > 50000 ? end.r + 1 : ref.to.row,
              right = ref.to.col > 1000 ? end.c + 1 : ref.to.col;
            if ((bottom - ref.from.row + 1) * (right - ref.from.col + 1) > 200000)
              throw new Parser.FormulaError('#LIMIT!');
            const rows: unknown[][] = [];
            for (let r = ref.from.row; r <= bottom; r++) {
              const row: unknown[] = [];
              for (let c = ref.from.col; c <= right; c++) row.push(get(ref.sheet, r, c));
              rows.push(row);
            }
            return rows;
          },
          onVariable: (name) => {
            const item = book.names[name.toUpperCase()];
            if (!item) return null;
            const s = book.sheets.find((s) => s.id === item.sheet);
            if (!s) return null;
            const { s: start, e } = rangeOf(item.range);
            return {
              sheet: s.name,
              from: { row: start.r + 1, col: start.c + 1 },
              to: { row: e.r + 1, col: e.c + 1 },
            };
          },
        }));
      depth++;
      try {
        const match = input.match(arrayFormula);
        value = match
          ? spill(
              match,
              {
                charge,
                evaluate: (s) => parser.parse(s, { sheet: sheet.name, row: r, col: c }, true),
                read: (row, col, tab) => get(tab ?? sheet.name, row, col),
                lookup: (row, col, tab) => {
                  const src = find(tab ?? sheet.name);
                  if (!src) throw Error('#REF!');
                  const value = get(src.name, row, col);
                  const matrix = arrays.get(src.id + '!' + address(row - 1, col - 1));
                  if (!matrix)
                    throw Error(
                      typeof value === 'string' && value.startsWith('#') ? value : '#REF!',
                    );
                  return matrix;
                },
              },
              (rows) => {
                register?.(sheet.id, key, rows.length, rows[0].length);
                arrays.set(id, rows);
                const end = bounds.get(sheet)!;
                end.r = Math.max(end.r, r + rows.length - 2);
                end.c = Math.max(end.c, c + rows[0].length - 2);
              },
              sheet,
              r,
              c,
              results[sheet.id],
            )
          : parser.parse(
              resolveSpills(
                input.slice(1),
                sheet.id,
                (row, col) => get(sheet.name, row, col),
                arrays,
              ),
              { sheet: sheet.name, row: r, col: c },
              true,
            );
      } finally {
        depth--;
      }
      if (value instanceof Error)
        value = value.name.startsWith('#') ? value.name : value.message || '#VALUE!';
      if (Array.isArray(value)) value = '#SPILL!';
      if (value instanceof Date) value = (value.getTime() - Date.UTC(1899, 11, 30)) / 86400000;
      if (typeof value === 'number' && !Number.isFinite(value)) value = '#NUM!';
      if (!['string', 'number', 'boolean'].includes(typeof value)) value = '#VALUE!';
      if (typeof value === 'string' && value.length > 32767) value = '#LIMIT!';
    } catch (e) {
      value =
        e instanceof Error
          ? e.name.startsWith('#')
            ? e.name
            : e.message.startsWith('#')
              ? e.message
              : '#VALUE!'
          : '#VALUE!';
    } finally {
      visiting.delete(id);
    }
    results[sheet.id][key] = value as Value;
    return value as Value;
  };
  for (const sheet of book.sheets)
    for (const ref of Object.keys(sheet.cells)) {
      const cell = sheet.cells[ref];
      if (
        cell.input?.startsWith('=') &&
        cell.input.length <= 8192 &&
        arrayFormula.test(cell.input)
      ) {
        const { r, c } = position(ref);
        get(sheet.name, r + 1, c + 1);
      }
    }
  for (const sheet of book.sheets)
    for (const ref of Object.keys(sheet.cells)) {
      const p = position(ref);
      results[sheet.id][ref] = get(sheet.name, p.r + 1, p.c + 1);
    }
  return results;
}

function resolveSpills(
  expression: string,
  sheet: string,
  read: (r: number, c: number) => Value,
  arrays: Map<string, Value[][]>,
) {
  if (!expression.includes('#')) return expression;
  return expression.replace(
    /"(?:[^"]|"")*"|(?<![\w.!])(\$?[A-Z]{1,3}\$?\d+)#/gi,
    (token, ref?: string) => {
      if (!ref) return token;
      const start = position(ref.toUpperCase());
      const base = address(start.r, start.c);
      const value = read(start.r + 1, start.c + 1);
      const rows = arrays.get(sheet + '!' + base);
      if (!rows) throw Error(typeof value === 'string' && value.startsWith('#') ? value : '#REF!');
      return base + ':' + address(start.r + rows.length - 1, start.c + rows[0].length - 1);
    },
  );
}
