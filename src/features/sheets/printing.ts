import { conditionColor } from './analysis';
import { SSF, utils } from 'xlsx';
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
  const p = sheet.paper ?? {};
  const heading = p.headings
    ? '<tr><th></th>' +
      Array.from(
        { length: e.c - s.c + 1 },
        (_, i) => '<th>' + utils.encode_col(s.c + i) + '</th>',
      ).join('') +
      '</tr>'
    : '';
  let html =
    (p.watermark
      ? '<div style="color:#7b8c87;font-size:24px;letter-spacing:2px;text-align:center">' +
        x(p.watermark) +
        '</div>'
      : '') +
    '<h1>' +
    x(sheet.name) +
    '</h1><table style="border-collapse:collapse;width:100%;table-layout:fixed;font-size:' +
    (p.scale ?? 100) * 0.14 +
    'px">' +
    (heading || p.titles ? '<thead>' + heading : '<tbody>');
  for (let r = s.r; r <= e.r; r++) {
    if (r === s.r && heading && !p.titles) html += '</thead><tbody>';
    html +=
      (p.breaks?.includes(r) && r > s.r
        ? '<tr data-page-break="true" style="break-before:page">'
        : '<tr>') + (p.headings ? '<th>' + (r + 1) + '</th>' : '');
    for (let c = s.c; c <= e.c; c++) {
      const key = address(r, c),
        cell = sheet.cells[key],
        style = cell?.style;
      let value = values[sheet.id]?.[key] ?? '';
      const fill =
        conditionColor(sheet, key, value) ?? style?.background ?? p.background ?? '#ffffff';
      try {
        if (typeof value === 'number' && style?.format) value = SSF.format(style.format, value);
      } catch {
        /* Retain the value. */
      }
      html += `<td style="border:${p.grid === false && !style?.border ? 'none' : '1px solid #999'};padding:5px;text-decoration:${style?.strike ? 'line-through' : style?.underline ? 'underline' : 'none'};font-family:${style?.font ?? 'sans-serif'};font-size:${((style?.size ?? 14) * (p.scale ?? 100)) / 100}px;overflow-wrap:anywhere;font-weight:${style?.bold ? 700 : 400};font-style:${style?.italic ? 'italic' : 'normal'};color:${style?.color ?? '#202824'};background:${fill};text-align:${style?.align ?? 'left'}">${cell?.picture ? '<img style="max-width:100%;max-height:110px" alt="" src="' + x(cell.picture) + '"/>' : x(String(value))}</td>`;
    }
    html += '</tr>';
    if (r === s.r && p.titles) html += '</thead><tbody>';
  }
  return html + '</tbody></table>';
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
      setup: {
        ...defaultSetup,
        landscape: sheet.landscape,
        size: sheet.paper?.size ?? 'A4',
        margin: sheet.paper?.margin ?? 15,
        header: sheet.paper?.header ?? book.name,
        footer: sheet.paper?.footer ?? '',
      },
    },
    html,
    signal,
    progress,
  );
}
