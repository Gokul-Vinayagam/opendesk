import { attribute, descendants } from './xml';
import type { SlideItem } from './slideModel';
export function odpStyles(...sources: Document[]) {
  const entries = new Map(
    sources.flatMap((source) =>
      descendants(source, 'style').map((s) => [attribute(s, 'name'), s] as const),
    ),
  );
  function prop(el: Element | undefined, group: string, key: string) {
    let style = el && entries.get(attribute(el, 'style-name'));
    for (let i = 0; style && i < 10; i++) {
      const p = descendants(style, group + '-properties')[0];
      const value = p && attribute(p, key);
      if (value) return value;
      style = entries.get(attribute(style, 'parent-style-name'));
    }
    return '';
  }
  const color = (value: string) => (/^#[\da-f]{6}$/i.test(value) ? value : undefined);
  function textProps(el: Element): Partial<SlideItem> {
    const p = descendants(el, 'p')[0],
      span = p && descendants(p, 'span')[0];
    const get = (key: string) =>
      prop(span, 'text', key) || prop(p, 'text', key) || prop(el, 'text', key);
    const size = get('font-size');
    const alignment = prop(p, 'paragraph', 'text-align');
    return {
      color: color(get('color')) ?? '#202824',
      bold: get('font-weight') === 'bold',
      fontSize: /^\d+(\.\d+)?pt$/.test(size) ? (parseFloat(size) * 96) / 72 : 24,
      align:
        alignment === 'center' ? 'center' : ['end', 'right'].includes(alignment) ? 'right' : 'left',
    };
  }
  return {
    textProps,
    background: (page: Element) => color(prop(page, 'drawing-page', 'fill-color')),
    hidden: (page: Element) =>
      prop(page, 'drawing-page', 'visibility') === 'hidden' ||
      attribute(page, 'visibility') === 'hidden',
    fill: (el: Element) =>
      prop(el, 'graphic', 'fill') === 'none' ? undefined : color(prop(el, 'graphic', 'fill-color')),
  };
}
export function odpParagraphs(parent: Element) {
  return descendants(parent, 'p')
    .map((p) => {
      let value = '';
      const walker = p.ownerDocument.createTreeWalker(p, 5);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (n.nodeType === 3) value += n.nodeValue ?? '';
        else {
          const el = n as Element;
          if (el.localName === 'tab') value += '\t';
          if (el.localName === 'line-break') value += '\n';
          if (el.localName === 's') {
            const count = Number(attribute(el, 'c') || 1);
            if (!Number.isSafeInteger(count) || count < 1 || count > 32767)
              throw new Error('Invalid or oversized ODP space run.');
            value += ' '.repeat(count);
          }
        }
        if (value.length > 32767) throw new Error('ODP text exceeds the slide object limit.');
      }
      return value;
    })
    .join('\n');
}
export function odpRows(table: Element) {
  if (['covered-table-cell', 'table'].some((tag) => descendants(table, tag).length))
    throw new Error('ODP nested or merged tables are unsupported.');
  const rows = descendants(table, 'table-row');
  if (rows.length > 40) throw new Error('ODP tables support up to 40 rows.');
  return rows.map((row) => {
    const cells = descendants(row, 'table-cell');
    if (
      cells.length > 12 ||
      [row, ...cells].some((el) =>
        Array.from(el.attributes).some(
          (a) =>
            (/(repeated|spanned)$/.test(a.localName) && a.value !== '1') ||
            a.localName === 'formula',
        ),
      )
    )
      throw new Error('ODP repeated cells, formulas or complex tables are unsupported.');
    return cells.map(
      (cell) => odpParagraphs(cell) || attribute(cell, 'string-value') || attribute(cell, 'value'),
    );
  });
}
