import * as XLSX from 'xlsx';
import { readBook, inspectBook, compareBooks, toJson } from './sheetData';
import { escapeXml } from './xml';
import { type Format, type Options, type Result, mime, textBlob, safeName } from './types';
export function convertSheet(
  data: ArrayBuffer,
  source: Format,
  target: Format,
  options: Options,
): Result {
  const book = readBook(data, source);
  inspectBook(book);
  const warnings = [
    'All worksheets retained. No formula recalculation: CSV/HTML/PDF use cached values or explicitly selected formula text. Charts, macros and advanced workbook styling are not transferred.',
  ];
  if (target === 'json')
    return {
      outputs: [
        { name: 'workbook.json', blob: textBlob(JSON.stringify(toJson(book), null, 2), 'json') },
      ],
      warnings,
    };
  if (['xlsx', 'xls', 'ods'].includes(target)) {
    if (
      target === 'xls' &&
      book.SheetNames.some((n) => XLSX.utils.decode_range(book.Sheets[n]['!ref'] || 'A1').e.c > 255)
    )
      throw new Error('XLS supports only 256 columns. Choose XLSX or ODS.');
    const bytes = XLSX.write(book, {
      type: 'array',
      bookType: target === 'xls' ? 'biff8' : (target as 'xlsx' | 'ods'),
      cellDates: true,
      compression: true,
    }) as ArrayBuffer;
    const check = XLSX.read(bytes, { type: 'array', cellDates: true, cellNF: true });
    compareBooks(book, check);
    return {
      outputs: [{ name: 'workbook.' + target, blob: new Blob([bytes], { type: mime[target] }) }],
      warnings,
    };
  }
  let escaped = false;
  const tables = book.SheetNames.map((name, index) => {
    const ws = book.Sheets[name];
    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
    if ((range.e.r + 1) * (range.e.c + 1) > 500000)
      throw new Error(
        'The rectangular output would exceed 500,000 cells. Choose XLSX or typed JSON.',
      );
    const rows: string[][] = [];
    for (let r = range.s.r; r <= range.e.r; r++) {
      const row: string[] = [];
      for (let c = range.s.c; c <= range.e.c; c++) {
        const cell = ws[XLSX.utils.encode_cell({ r, c })] as XLSX.CellObject | undefined;
        let value = '';
        if (cell) {
          if (cell.f && options.formulaMode === 'formulas') value = '=' + cell.f;
          else {
            if (cell.f && cell.v === undefined)
              throw new Error(
                'A formula has no cached value. Select Formula expressions or recalculate the source in a spreadsheet editor.',
              );
            value = cell.v === undefined ? '' : XLSX.utils.format_cell(cell);
            if (
              (target === 'csv' || target === 'tsv') &&
              options.safeCsv &&
              cell.t === 's' &&
              /^[=+@\-\t\r]/.test(value)
            ) {
              value = "'" + value;
              escaped = true;
            }
          }
        }
        row.push(value);
      }
      rows.push(row);
    }
    return { name, index, rows };
  });
  if (target === 'html' || target === 'pdf') {
    const html = tables
      .map(
        (t) =>
          '<h1>' +
          escapeXml(t.name) +
          '</h1><table>' +
          t.rows
            .map(
              (row) => '<tr>' + row.map((v) => '<td>' + escapeXml(v) + '</td>').join('') + '</tr>',
            )
            .join('') +
          '</table>',
      )
      .join('<div data-page-break="true"></div>');
    return {
      outputs: [
        {
          name: 'workbook.html',
          blob: textBlob(
            '<!doctype html><html><head><meta charset="utf-8"><title>Converted workbook</title></head><body>' +
              html +
              '</body></html>',
            'html',
          ),
          preview: html,
        },
      ],
      warnings,
    };
  }
  const delimiter = target === 'tsv' ? '\t' : ',';
  if (escaped)
    warnings.push(
      'Spreadsheet-safe text: cells beginning with formula-control characters were prefixed with an apostrophe. Disable safe CSV only for trusted data requiring exact strings.',
    );
  return {
    outputs: tables.map((t) => ({
      name: String(t.index + 1).padStart(2, '0') + '-' + safeName(t.name) + '.' + target,
      blob: textBlob(
        t.rows
          .map((row) => row.map((v) => '"' + v.replaceAll('"', '""') + '"').join(delimiter))
          .join('\r\n'),
        target,
      ),
    })),
    warnings,
  };
}
