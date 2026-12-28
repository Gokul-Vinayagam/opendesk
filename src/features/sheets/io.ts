import { restoreArrays, writeArrays } from './excelArrays';
import { arrayFormula } from './arrays';
import { safeLink } from './desk/properties';
import { matchesCell, dateSerial, restoreDates } from './cellRules';
import * as XLSX from 'xlsx';
import { readBook, compareBooks, toJson } from '../converter/sheetData';
import { convertSheet } from '../converter/spreadsheets';
import { defaults, mime, type Format, type Output } from '../converter/types';
import {
  blankBook,
  rangeOf,
  blankSheet,
  extent,
  scalar,
  type Book,
  type Results,
  type Style,
} from './model';
import { readNative } from './validate';
import { importStyles } from './importStyles';
import { styledXlsx } from './xlsxStyle';
export function importBook(data: ArrayBuffer, name: string): Book {
  if (data.byteLength > 30_000_000) throw new Error('Import is limited to 30 MB.');
  const ext = name.split('.').pop()?.toLowerCase();
  if (ext === 'opensheet')
    return { ...readNative(new TextDecoder().decode(data)), id: crypto.randomUUID() };
  if (ext === 'json') {
    const json = JSON.parse(new TextDecoder().decode(data)) as { opendeskSheets?: Book };
    if (json.opendeskSheets)
      return { ...readNative(JSON.stringify(json.opendeskSheets)), id: crypto.randomUUID() };
  }
  if (!['xlsx', 'xls', 'ods', 'csv', 'tsv', 'json'].includes(ext ?? ''))
    throw new Error('Open XLSX, XLS, ODS, CSV, TSV, JSON or OpenDesk workbook files.');
  const source = readBook(data, ext as Format, true, ext === 'xlsx' ? restoreArrays : undefined);
  const book = blankBook(name.replace(/\.[^.]+$/, ''));
  book.sheets = [];
  for (const name of source.SheetNames) {
    const ws = source.Sheets[name],
      sheet = blankSheet(name);
    for (const [key, value] of Object.entries(ws)) {
      if (key.startsWith('!')) continue;
      const c = value as XLSX.CellObject;
      let input = c.f
        ? '=' + c.f
        : c.v instanceof Date
          ? String((c.v.getTime() - Date.UTC(1899, 11, 30)) / 86400000)
          : String(c.v ?? '');
      if (
        !c.f &&
        c.t === 's' &&
        (input.startsWith('=') || input.startsWith("'") || typeof scalar(input) !== 'string')
      )
        input = "'" + input;
      const style: Style = {};
      if (typeof c.z === 'string') style.format = c.z;
      sheet.cells[key] = {
        input,
        style,
        link: c.l && safeLink(c.l.Target) ? c.l.Target : undefined,
        comment: c.c?.map((c) => c.t).join('\n'),
      };
    }
    const end = extent(sheet);
    sheet.rows = Math.max(100, end.r + 1);
    sheet.cols = Math.max(26, end.c + 1);
    sheet.merges = (ws['!merges'] ?? []).map(XLSX.utils.encode_range);
    (ws['!cols'] ?? []).forEach((col, i) => {
      sheet.widths[i] = Math.max(60, Math.min(500, col.wpx ?? (col.wch ?? 16) * 7));
    });
    book.sheets.push(sheet);
  }
  for (const n of source.Workbook?.Names ?? []) {
    if (
      n.Name.toLowerCase() === '_xlnm.print_titles' &&
      n.Sheet !== undefined &&
      book.sheets[n.Sheet] &&
      n.Ref.endsWith('!$1:$1')
    )
      book.sheets[n.Sheet].paper = { titles: true };
    const match = n.Ref.match(/^'?(.+?)'?!\$?([A-Z]+)\$?(\d+)(?::\$?([A-Z]+)\$?(\d+))?$/);
    if (!match) continue;
    const sheet = book.sheets.find((s) => s.name === match[1].replaceAll("''", "'"));
    if (n.Name.toLowerCase() === '_xlnm.print_area') {
      if (sheet) {
        const ref = match[2] + match[3] + (match[4] ? ':' + match[4] + match[5] : '');
        try {
          rangeOf(ref);
          sheet.printArea = ref;
        } catch {
          (book.importWarnings ??= []).push('Print area outside the worksheet limit.');
        }
      }
      continue;
    }
    if (n.Name.toLowerCase().startsWith('_xlnm.')) continue;
    if (sheet)
      book.names[n.Name.toUpperCase()] = {
        sheet: sheet.id,
        range: match[2] + match[3] + (match[4] ? ':' + match[4] + match[5] : ''),
      };
  }
  if (ext === 'xlsx') {
    importStyles(book, source, data);
    for (const sheet of book.sheets) restoreDates(sheet);
  }
  return book;
}
export function workbook(book: Book, results: Results, excel = false): XLSX.WorkBook {
  const out = XLSX.utils.book_new();
  for (const sheet of book.sheets) {
    const ws: XLSX.WorkSheet = {};
    const end = extent(sheet);
    for (const [key, value] of Object.entries(results[sheet.id] ?? {})) {
      if (sheet.cells[key]) continue;
      const p = XLSX.utils.decode_cell(key);
      end.r = Math.max(end.r, p.r);
      end.c = Math.max(end.c, p.c);
      ws[key] = {
        t: typeof value === 'number' ? 'n' : typeof value === 'boolean' ? 'b' : 's',
        v: value,
      };
    }
    ws['!ref'] = `A1:${XLSX.utils.encode_cell(end)}`;
    for (const [key, cell] of Object.entries(sheet.cells)) {
      const date =
        excel &&
        /^\d{4}-\d\d-\d\d$/.test(cell.input) &&
        sheet.rules.some((r) => r.kind === 'date' && matchesCell(r.range, key));
      const value = date
        ? dateSerial(cell.input)
        : (results[sheet.id]?.[key] ?? scalar(cell.input));
      const isError =
        cell.input.startsWith('=') && typeof value === 'string' && value.startsWith('#');
      ws[key] = {
        t: isError ? 'e' : typeof value === 'number' ? 'n' : typeof value === 'boolean' ? 'b' : 's',
        v: isError
          ? ({ '#DIV/0!': 7, '#N/A': 42, '#NAME?': 29, '#REF!': 23, '#NUM!': 36 }[String(value)] ??
            15)
          : value,
        f: cell.input.startsWith('=') ? cell.input.slice(1) : undefined,
        z: date ? 'yyyy-mm-dd' : cell.style?.format,
        l: cell.link ? { Target: cell.link } : undefined,
        c: cell.comment ? [{ a: 'OpenDesk', t: cell.comment }] : undefined,
      };
    }
    ws['!merges'] = sheet.merges.map(XLSX.utils.decode_range);
    ws['!cols'] = Array.from({ length: end.c + 1 }, (_, i) => ({ wpx: sheet.widths[i] ?? 120 }));
    if (sheet.protected && !sheet.pivot)
      ws['!protect'] = { selectLockedCells: true, selectUnlockedCells: true };
    if (Object.keys(sheet.filters).length) ws['!autofilter'] = { ref: ws['!ref'] };
    XLSX.utils.book_append_sheet(out, ws, sheet.name);
  }
  out.Workbook = {
    Names: Object.entries(book.names).map(([Name, n]) => ({
      Name,
      Ref:
        "'" +
        book.sheets.find((s) => s.id === n.sheet)?.name.replaceAll("'", "''") +
        "'!" +
        n.range,
    })),
  };
  if (excel)
    book.sheets.forEach((sheet, i) => {
      if (sheet.paper?.titles)
        out.Workbook!.Names!.push({
          Name: '_xlnm.Print_Titles',
          Sheet: i,
          Ref: "'" + sheet.name.replaceAll("'", "''") + "'!$1:$1",
        });
      if (!sheet.printArea) return;
      rangeOf(sheet.printArea);
      const area = sheet.printArea.replace(
        /([A-Z]+)(\d+)/g,
        (_all, c: string, r: string) => '$' + c + '$' + r,
      );
      out.Workbook!.Names!.push({
        Name: '_xlnm.Print_Area',
        Sheet: i,
        Ref: "'" + sheet.name.replaceAll("'", "''") + "'!" + area,
      });
    });
  return out;
}
export function exportBook(
  book: Book,
  results: Results,
  format: string,
  formulaText = false,
  valuesOnly = false,
): Output[] {
  if (format === 'opensheet')
    return [
      {
        name: book.name + '.opensheet',
        blob: new Blob([JSON.stringify(book)], { type: 'application/x-opendesk-sheets+json' }),
      },
    ];
  if (
    !valuesOnly &&
    ['xls', 'ods'].includes(format) &&
    book.sheets.some((s) => Object.values(s.cells).some((c) => arrayFormula.test(c.input)))
  )
    throw Error(
      'Dynamic array formulas require XLSX or OpenDesk format. Select calculated values only to export a static spreadsheet copy.',
    );
  const source = workbook(book, results, format === 'xlsx');
  if (
    format === 'xls' &&
    !valuesOnly &&
    book.sheets.some((s) => Object.values(s.cells).some((c) => c.input.startsWith('=')))
  )
    throw new Error(
      'Legacy XLS cannot preserve formulas with this export engine. Choose XLSX/ODS, or explicitly export a calculated values-only copy.',
    );
  if (valuesOnly)
    for (const sheet of Object.values(source.Sheets))
      for (const [key, cell] of Object.entries(sheet))
        if (!key.startsWith('!')) delete (cell as XLSX.CellObject).f;
  if (format === 'json')
    return [
      {
        name: book.name + '.json',
        blob: new Blob([JSON.stringify({ ...toJson(source), opendeskSheets: book }, null, 2)], {
          type: 'application/json',
        }),
      },
    ];
  if (format === 'xlsx' && !valuesOnly) writeArrays(book, source);
  const bytes = XLSX.write(source, {
    type: 'array',
    bookType: 'xlsx',
    compression: true,
  }) as ArrayBuffer;
  if (format === 'xlsx') {
    const data = styledXlsx(bytes, book);
    compareBooks(source, XLSX.read(data, { type: 'array', cellNF: true, xlfn: true }));
    return [
      {
        name: book.name + '.xlsx',
        blob: new Blob([data as Uint8Array<ArrayBuffer>], { type: mime.xlsx }),
      },
    ];
  }
  return convertSheet(bytes, 'xlsx', format as Format, {
    ...defaults,
    formulaMode: formulaText ? 'formulas' : 'values',
  }).outputs.map((o) => ({ ...o, name: book.name + '-' + o.name }));
}
