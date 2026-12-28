import type { OcrLine, OcrWord } from './types';
const middle = (w: OcrWord) => (w.box.y0 + w.box.y1) / 2;
export function detectRows(lines: OcrLine[], spacing = 1.6, cuts: number[] = []) {
  const items = lines
    .flatMap((l) =>
      l.text !== l.original || !l.words.length
        ? [{ text: l.text, box: l.box, confidence: l.confidence }]
        : l.words,
    )
    .filter((w) => w.text.trim())
    .sort((a, b) => middle(a) - middle(b));
  if (!items.length || items.length > 8000) throw Error('Select a page with 1–8,000 words.');
  const heights = items.map((w) => w.box.y1 - w.box.y0).sort((a, b) => a - b);
  const unit = Math.max(2, heights[Math.floor(heights.length / 2)]);
  const rows: OcrWord[][] = [];
  for (const w of items) {
    const row = rows.at(-1);
    if (!row || middle(w) - middle(row[0]) > unit * 0.6) rows.push([w]);
    else row.push(w);
  }
  if (cuts.length) {
    if (
      cuts.length > 79 ||
      rows.length * (cuts.length + 1) > 25000 ||
      cuts.some((x, i) => !Number.isFinite(x) || x <= 0 || (i && x <= cuts[i - 1]))
    )
      throw Error('Use increasing positive column boundaries and at most 25,000 cells.');
    return rows.map((row) => {
      const cells = Array<string>(cuts.length + 1).fill('');
      for (const word of row.sort((a, b) => a.box.x0 - b.box.x0)) {
        const middle = (word.box.x0 + word.box.x1) / 2;
        const index = cuts.findIndex((x) => middle < x);
        const k = index < 0 ? cuts.length : index;
        cells[k] = (cells[k] + ' ' + word.text).trim();
      }
      return cells;
    });
  }
  const groups = rows.map((row) => {
    const cells: OcrWord[] = [];
    for (const w of row.sort((a, b) => a.box.x0 - b.box.x0)) {
      const prev = cells.at(-1);
      if (!prev || w.box.x0 - prev.box.x1 > unit * spacing) cells.push({ ...w, box: { ...w.box } });
      else {
        prev.text += ' ' + w.text;
        prev.box.x1 = Math.max(prev.box.x1, w.box.x1);
        prev.confidence = Math.min(prev.confidence, w.confidence);
      }
    }
    return cells;
  });
  const columns: { x: number; n: number }[] = [];
  for (const cell of groups.flat().sort((a, b) => a.box.x0 - b.box.x0)) {
    const last = columns.at(-1);
    if (!last || cell.box.x0 - last.x > unit * spacing) columns.push({ x: cell.box.x0, n: 1 });
    else last.x += (cell.box.x0 - last.x) / ++last.n;
  }
  const anchors = columns.filter((c) => c.n >= Math.min(2, rows.length));
  const grid =
    anchors.length > 1 && anchors.length >= Math.max(...groups.map((g) => g.length))
      ? anchors
      : columns;
  if (grid.length > 80 || rows.length * grid.length > 25000)
    throw Error('Too many cells. Increase the column gap or use a smaller crop.');
  return groups.map((row) => {
    const values = grid.map(() => '');
    for (const cell of row) {
      const best = grid.reduce(
        (k, c, i) => (Math.abs(c.x - cell.box.x0) < Math.abs(grid[k].x - cell.box.x0) ? i : k),
        0,
      );
      values[best] = (values[best] + ' ' + cell.text).trim();
    }
    return values;
  });
}
export function literal(value: string) {
  return (/^[-+]?(?:0|[1-9]\d{0,13})(?:\.\d+)?$/.test(value) && value.length <= 15) || !value
    ? value
    : "'" + value;
}
