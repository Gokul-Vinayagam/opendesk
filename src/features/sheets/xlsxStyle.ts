import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate';
import { escapeXml as x } from '../converter/xml';
import type { Book, Style } from './model';
export function styledXlsx(data: ArrayBuffer, book: Book): Uint8Array {
  const files = unzipSync(new Uint8Array(data));
  let styles = strFromU8(files['xl/styles.xml']);
  const fonts = ['<font><sz val="11"/><name val="Calibri"/></font>'];
  const fills = [
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
  ];
  const borders = [
    '<border><left/><right/><top/><bottom/><diagonal/></border>',
    '<border>' +
      ['left', 'right', 'top', 'bottom']
        .map((s) => `<${s} style="thin"><color rgb="FF9AA49E"/></${s}>`)
        .join('') +
      '<diagonal/></border>',
  ];
  const oldXfs = styles.match(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/)?.[1] ?? '';
  const xfs: string[] = oldXfs.match(/<xf\b[^>]*(?:\/>|>[\s\S]*?<\/xf>)/g) ?? [];
  const indices = new Map<string, number>();
  const index = (style: Style, old: number) => {
    const key = JSON.stringify([style, old]);
    if (indices.has(key)) return indices.get(key)!;
    const numFmt = xfs[old]?.match(/numFmtId="(\d+)"/)?.[1] ?? '0';
    const font = fonts.length;
    fonts.push(
      `<font><sz val="${style.size ?? 11}"/><name val="Calibri"/>${style.bold ? '<b/>' : ''}${style.italic ? '<i/>' : ''}${style.underline ? '<u/>' : ''}${style.color ? `<color rgb="FF${style.color.slice(1)}"/>` : ''}</font>`,
    );
    const fill = style.background ? fills.length : 0;
    if (style.background)
      fills.push(
        `<fill><patternFill patternType="solid"><fgColor rgb="FF${style.background.slice(1)}"/><bgColor indexed="64"/></patternFill></fill>`,
      );
    const n = xfs.length;
    xfs.push(
      `<xf numFmtId="${numFmt}" fontId="${font}" fillId="${fill}" borderId="${style.border ? 1 : 0}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${style.align ?? 'left'}" wrapText="${style.wrap ? 1 : 0}"/></xf>`,
    );
    indices.set(key, n);
    return n;
  };
  book.sheets.forEach((sheet, i) => {
    const path = `xl/worksheets/sheet${i + 1}.xml`;
    let xml = strFromU8(files[path]);
    xml = xml.replace(/<c\b([^>]*\br="([A-Z]+\d+)"[^>]*)>/g, (all, attrs: string, ref: string) => {
      const style = sheet.cells[ref]?.style;
      if (!style) return all;
      const old = Number(attrs.match(/\bs="(\d+)"/)?.[1] ?? 0);
      return `<c${attrs.replace(/\s+s="\d+"/, '')} s="${index(style, old)}">`;
    });
    const pane =
      sheet.freeze || sheet.freezeCols
        ? `<pane xSplit="${sheet.freezeCols}" ySplit="${sheet.freeze}" topLeftCell="${String.fromCharCode(65 + sheet.freezeCols)}${sheet.freeze + 1}" activePane="bottomRight" state="frozen"/>`
        : '';
    xml = xml.replace(
      /<sheetViews[\s\S]*?<\/sheetViews>/,
      `<sheetViews><sheetView workbookViewId="0">${pane}</sheetView></sheetViews>`,
    );
    if (sheet.rules.length) {
      const rules = sheet.rules
        .map(
          (r) =>
            `<dataValidation type="${r.kind === 'number' ? 'decimal' : r.kind}" sqref="${x(r.range)}" allowBlank="1" showErrorMessage="1" errorTitle="Invalid value" error="Check the cell validation rule"${r.kind === 'number' ? ' operator="between"' : ''}><formula1>${r.kind === 'list' ? x('"' + (r.values ?? []).join(',') + '"') : (r.min ?? 0)}</formula1>${r.kind === 'number' ? `<formula2>${r.max ?? 1e15}</formula2>` : ''}</dataValidation>`,
        )
        .join('');
      xml = xml.replace(
        '</worksheet>',
        `<dataValidations count="${sheet.rules.length}">${rules}</dataValidations></worksheet>`,
      );
    }
    files[path] = strToU8(xml);
  });
  const replace = (tag: string, items: string[]) => {
    styles = styles.replace(
      new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`),
      `<${tag} count="${items.length}">${items.join('')}</${tag}>`,
    );
  };
  replace('fonts', fonts);
  replace('fills', fills);
  replace('borders', borders);
  replace('cellXfs', xfs);
  files['xl/styles.xml'] = strToU8(styles);
  return zipSync(files);
}
