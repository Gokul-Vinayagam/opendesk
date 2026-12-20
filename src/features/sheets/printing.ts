import { conditionColor } from './analysis';
import { SSF } from 'xlsx';
import { escapeXml as x } from '../converter/xml';
import { renderCancelable } from '../writer/pdfExport';
import { blankBody, defaultSetup } from '../writer/model';
import { address, extent, rangeOf, type Book, type Sheet, type Results } from './model';
export function printHtml(sheet: Sheet, values: Results) {
  const { s, e } = rangeOf(sheet.printArea || 'A1:' + address(extent(sheet).r, extent(sheet).c));
  if ((e.r - s.r + 1) * (e.c - s.c + 1) > 10000 || e.c - s.c > 19)
    throw new Error(
      'Print/PDF supports 10,000 cells and 20 columns. Set a smaller print area for readable output.',
    );
  let html =
    '<h1>' +
    x(sheet.name) +
    '</h1><table style="border-collapse:collapse;width:100%;table-layout:fixed">';
  for (let r = s.r; r <= e.r; r++) {
    html += '<tr>';
    for (let c = s.c; c <= e.c; c++) {
      const key = address(r, c),
        cell = sheet.cells[key],
        style = cell?.style;
      let value = values[sheet.id]?.[key] ?? '';
      const fill = conditionColor(sheet, key, value) ?? style?.background ?? '#ffffff';
      try {
        if (typeof value === 'number' && style?.format) value = SSF.format(style.format, value);
      } catch {
        /* Retain the value. */
      }
      html += `<td style="border:1px solid #999;padding:5px;overflow-wrap:anywhere;font-weight:${style?.bold ? 700 : 400};font-style:${style?.italic ? 'italic' : 'normal'};color:${style?.color ?? '#202824'};background:${fill};text-align:${style?.align ?? 'left'}">${x(String(value))}</td>`;
    }
    html += '</tr>';
  }
  return html + '</table>';
}
export async function sheetPdf(
  book: Book,
  sheet: Sheet,
  values: Results,
  signal: AbortSignal,
  progress: (s: string) => void,
) {
  const html = printHtml(sheet, values);
  return renderCancelable(
    {
      version: 1,
      id: book.id,
      name: book.name,
      body: blankBody(),
      setup: { ...defaultSetup, landscape: sheet.landscape, header: book.name },
    },
    html,
    signal,
    progress,
  );
}
