import type { Item } from './model';
export const chartKinds = ['column', 'line', 'pie'] as const;
export function validateRows(rows: unknown): asserts rows is string[][] {
  if (
    !Array.isArray(rows) ||
    rows.length < 1 ||
    rows.length > 40 ||
    !Array.isArray(rows[0]) ||
    rows[0].length < 1 ||
    rows[0].length > 12
  )
    throw new Error('Tables support 1–40 rows and 1–12 columns.');
  const width = rows[0].length;
  if (
    rows.some(
      (row) =>
        !Array.isArray(row) ||
        row.length !== width ||
        row.some((cell) => typeof cell !== 'string' || cell.length > 2000),
    )
  )
    throw new Error('Table rows must have matching columns and text cells up to 2,000 characters.');
}
export function series(o: Item) {
  const rows = o.rows ?? [];
  validateRows(rows);
  if (rows.length < 2 || rows[0].length < 2)
    throw new Error('Charts need headers, labels and at least one numeric series.');
  return rows[0].slice(1).map((name, col) => ({
    name,
    labels: rows.slice(1).map((r) => r[0]),
    values: rows.slice(1).map((r) => {
      const text = r[col + 1].trim();
      if (!text || !Number.isFinite(Number(text)))
        throw new Error('Every chart value must be a finite number.');
      const n = Number(text);
      if (o.chartKind === 'pie' && n < 0)
        throw new Error('Pie charts require non-negative values.');
      return n;
    }),
  }));
}
