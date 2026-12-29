import type { WorkBook, CellObject } from 'xlsx';
import { arrayNames, arrayFormula } from './arrayInput';
import { address, position, rangeOf, type Book } from './model';
import { calculate } from './formulas';
const quoted = /"(?:[^"]|"")*"|'(?:[^']|'')*'/g;
function transform(input: string, apply: (s: string) => string) {
  let start = 0,
    out = '';
  for (const match of input.matchAll(quoted)) {
    out += apply(input.slice(start, match.index)) + match[0];
    start = match.index + match[0].length;
  }
  return out + apply(input.slice(start));
}
const names = new Set(
  arrayNames.filter(
    (n) => !['TREND', 'GROWTH', 'TRANSPOSE', 'MMULT', 'MINVERSE', 'FREQUENCY'].includes(n),
  ),
);
const encode = (s: string) =>
  transform(s, (part) =>
    part
      .replace(/\b([a-z]+)(?=\s*\()/gi, (word: string) => {
        const name = word.toUpperCase();
        if (!names.has(name)) return word;
        return '_xlfn.' + (['SORT', 'FILTER'].includes(name) ? '_xlws.' : '') + name;
      })
      .replace(/(\$?[A-Za-z]{1,3}\$?\d+)#/g, '_xlfn.ANCHORARRAY($1)'),
  );
const decode = (s: string) =>
  transform(s, (part) =>
    part
      .replace(/\b(?:_xlfn\.)?(?:_xlws\.)?ANCHORARRAY\((\$?[A-Za-z]{1,3}\$?\d+)\)/gi, '$1#')
      .replace(/\b(?:_xlfn\.)?_xlws\./gi, ''),
  );
export type Legacy = { sheet: string; key: string; height: number; width: number };
export function restoreArrays(source: WorkBook, legacy?: Legacy[]) {
  let found = false;
  for (const [name, sheet] of Object.entries(source.Sheets)) {
    const areas = new Map<string, string>();
    for (const [key, c] of Object.entries(sheet)) {
      if (key.startsWith('!')) continue;
      const cell = c as CellObject;
      if (cell.f) cell.f = decode(cell.f);
      if (!cell.F || !cell.f) continue;
      const { s, e } = rangeOf(cell.F);
      if (
        (!cell.D &&
          (!legacy ||
            !/^\s*(?:TREND|GROWTH|TRANSPOSE|MMULT|MINVERSE|FREQUENCY)\s*\(/i.test(cell.f))) ||
        address(s.r, s.c) !== key ||
        !arrayFormula.test('=' + cell.f) ||
        (e.r - s.r + 1) * (e.c - s.c + 1) > 50000
      )
        throw Error('Unsupported Excel array. Export a values-only source copy.');
      if (!cell.D) legacy?.push({ sheet: name, key, height: e.r - s.r + 1, width: e.c - s.c + 1 });
      areas.set(cell.F, key);
      found = true;
    }
    for (const [key, c] of Object.entries(sheet)) {
      if (key.startsWith('!')) continue;
      const cell = c as CellObject;
      if (!cell.F) continue;
      const anchor = areas.get(cell.F);
      if (!anchor) throw Error('Missing supported dynamic array formula.');
      if (key !== anchor) {
        if (cell.f) throw Error('Overlapping arrays are unsupported.');
        cell.v = undefined;
        cell.t = 'z';
      }
      delete cell.F;
      delete cell.D;
    }
  }
  return found;
}
export function writeArrays(book: Book, source: WorkBook) {
  if (
    !book.sheets.some((sheet) => Object.values(sheet.cells).some((c) => arrayFormula.test(c.input)))
  )
    return;
  const refs = new Map<string, string>();
  calculate(book, (id, key, h, w) => {
    const p = position(key);
    refs.set(id + '!' + key, key + ':' + address(p.r + h - 1, p.c + w - 1));
  });
  for (const sheet of book.sheets) {
    const ws = source.Sheets[sheet.name];
    for (const [key, cell] of Object.entries(sheet.cells)) {
      if (!cell.input.startsWith('=')) continue;
      const x = ws[key] as CellObject;
      if (arrayFormula.test(cell.input)) {
        const area = refs.get(sheet.id + '!' + key);
        if (!area)
          throw Error(
            'Resolve the array error in ' + sheet.name + ' ' + key + ' before exporting formulas.',
          );
        x.F = area;
        x.D = true;
      }
      if (x.f) x.f = encode(x.f);
    }
  }
}

export function verifyLegacy(book: Book, legacy: Legacy[]) {
  if (!legacy.length) return;
  const sheets = new Map(book.sheets.map((s) => [s.id, s.name]));
  const pending = new Map(legacy.map((area) => [area.sheet + '!' + area.key, area]));
  calculate(book, (id, key, h, w) => {
    const name = sheets.get(id) + '!' + key,
      entry = pending.get(name);
    if (entry && entry.height === h && entry.width === w) pending.delete(name);
  });
  if (pending.size)
    throw Error(
      'A fixed Excel array does not match its calculated dimensions. Use a values-only source copy.',
    );
  (book.importWarnings ??= []).push(
    legacy.length +
      ' fixed Excel arrays converted to dynamic arrays. Check spill ranges after editing.',
  );
}
