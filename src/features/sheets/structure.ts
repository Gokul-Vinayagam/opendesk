import { address, position, rangeOf, type Book, type Sheet } from './model';
export function alterStructure(
  book: Book,
  sheetId: string,
  axis: 'row' | 'column',
  index: number,
  remove: boolean,
): Book {
  const target = book.sheets.find((s) => s.id === sheetId);
  if (!target) throw new Error('Sheet not found.');
  if (target.protected) throw new Error('Unprotect this sheet before changing its structure.');
  const dimension = axis === 'row' ? target.rows : target.cols,
    limit = axis === 'row' ? 50000 : 1000;
  if (
    index < 0 ||
    index >= dimension ||
    (remove && dimension === 1) ||
    (!remove && dimension >= limit)
  )
    throw new Error('This structural change exceeds worksheet bounds.');
  const coordinate = (n: number) =>
    remove ? (n === index ? -1 : n > index ? n - 1 : n) : n >= index ? n + 1 : n;
  const cell = (ref: string) => {
    const p = position(ref),
      n = coordinate(axis === 'row' ? p.r : p.c);
    if (n < 0) return '#REF!';
    return address(axis === 'row' ? n : p.r, axis === 'column' ? n : p.c);
  };
  const range = (ref: string) => {
    const { s, e } = rangeOf(ref),
      a = axis === 'row' ? s.r : s.c,
      b = axis === 'row' ? e.r : e.c;
    if (remove && a === b && a === index) return '';
    const start = remove && a === index ? a : coordinate(a),
      end = remove && b === index ? b - 1 : coordinate(b);
    return (
      address(axis === 'row' ? start : s.r, axis === 'column' ? start : s.c) +
      ':' +
      address(axis === 'row' ? end : e.r, axis === 'column' ? end : e.c)
    );
  };
  const reference = (text: string) => {
    const strip = text.replaceAll('$', '');
    const mapped = text.includes(':') ? range(strip) || '#REF!' : cell(strip);
    if (mapped === '#REF!') return mapped;
    return mapped
      .split(':')
      .map((ref, i) => {
        const old = text.split(':')[i] ?? text;
        return (
          (old.startsWith('$') ? '$' : '') +
          ref.replace(/\d+$/, '') +
          (old.match(/\$\d+$/) ? '$' : '') +
          ref.match(/\d+$/)![0]
        );
      })
      .join(':');
  };
  const formula = (input: string, owner: Sheet) =>
    input.startsWith('=')
      ? input
          .split(/("(?:[^"]|"")*")/g)
          .map((part, i) =>
            i % 2
              ? part
              : part.replace(
                  /(?<![A-Za-z0-9_])(?:(?:'((?:[^']|'')+)'|([A-Za-z_][A-Za-z0-9_]*))!)?(\$?[A-Z]{1,3}\$?[1-9]\d*(?::\$?[A-Z]{1,3}\$?[1-9]\d*)?)(?![A-Za-z0-9_(])/g,
                  (full, quoted: string | undefined, plain: string | undefined, ref: string) => {
                    const name = quoted?.replaceAll("''", "'") ?? plain;
                    if (
                      name ? name.toLowerCase() !== target.name.toLowerCase() : owner.id !== sheetId
                    )
                      return full;
                    return full.slice(0, full.length - ref.length) + reference(ref);
                  },
                ),
          )
          .join('')
      : input;
  return {
    ...book,
    names: Object.fromEntries(
      Object.entries(book.names).flatMap(([n, v]) => {
        const r = v.sheet === sheetId ? range(v.range) : v.range;
        return r ? [[n, { ...v, range: r }]] : [];
      }),
    ),
    sheets: book.sheets.map((sheet) => {
      const changed = sheet.id === sheetId,
        cells: Sheet['cells'] = {};
      for (const [key, value] of Object.entries(sheet.cells)) {
        const k = changed ? cell(key) : key;
        if (k === '#REF!') continue;
        cells[k] = {
          ...value,
          input: formula(value.input, sheet),
          spark: changed && value.spark ? range(value.spark) || undefined : value.spark,
        };
      }
      const link = sheet.pivot;
      if (link?.source === sheetId) {
        const field = (n: number) => (axis === 'column' ? coordinate(n) : n);
        const next = {
          ...link,
          range: range(link.range),
          row: field(link.row),
          value: field(link.value),
          column: link.column === undefined ? undefined : field(link.column),
        };
        if (
          (axis === 'row' && remove && index === rangeOf(link.range).s.r) ||
          !next.range ||
          Math.min(next.row, next.value, next.column ?? 0) < 0 ||
          rangeOf(next.range).s.r === rangeOf(next.range).e.r
        )
          throw new Error('This change removes a linked pivot field. Detach the summary first.');
        return { ...sheet, cells, pivot: next };
      }
      if (!changed) return { ...sheet, cells };
      const maps = (values: Record<string, string | number>) =>
        Object.fromEntries(
          Object.entries(values).flatMap(([k, v]) => {
            const n = coordinate(Number(k));
            return n < 0 ? [] : [[n, v]];
          }),
        );
      return {
        ...sheet,
        cells,
        rows: sheet.rows + (axis === 'row' ? (remove ? -1 : 1) : 0),
        cols: sheet.cols + (axis === 'column' ? (remove ? -1 : 1) : 0),
        merges: sheet.merges.map(range).filter(Boolean),
        rules: sheet.rules.map((r) => ({ ...r, range: range(r.range) })).filter((r) => r.range),
        conditions: sheet.conditions
          .map((r) => ({ ...r, range: range(r.range) }))
          .filter((r) => r.range),
        charts: sheet.charts.map((r) => ({ ...r, range: range(r.range) })).filter((r) => r.range),
        groups: sheet.groups?.map((g) => ({ ...g, range: range(g.range) })).filter((g) => g.range),
        paper:
          axis === 'row' && sheet.paper
            ? {
                ...sheet.paper,
                breaks: sheet.paper.breaks?.map((n) => coordinate(n - 1) + 1).filter((n) => n > 0),
              }
            : sheet.paper,
        printArea: sheet.printArea ? range(sheet.printArea) : '',
        widths: axis === 'column' ? (maps(sheet.widths) as Record<string, number>) : sheet.widths,
        filters:
          axis === 'column' ? (maps(sheet.filters) as Record<string, string>) : sheet.filters,
      };
    }),
  };
}
