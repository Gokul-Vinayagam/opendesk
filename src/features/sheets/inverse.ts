import type { Value } from './model';
export function inverse(rows: Value[][], charge: (n: number) => void) {
  const size = rows.length;
  if (
    !size ||
    rows.some(
      (row) => row.length !== size || row.some((v) => typeof v !== 'number' || !Number.isFinite(v)),
    )
  )
    throw Error('#VALUE!');
  if (size > 32) throw Error('#LIMIT!');
  charge(size ** 3);
  const a = rows.map((r, i) => r.map(Number).concat(r.map((_, j) => Number(i === j))));
  for (let i = 0; i < size; i++) {
    let best = i;
    for (let k = i + 1; k < size; k++) if (Math.abs(a[k][i]) > Math.abs(a[best][i])) best = k;
    [a[i], a[best]] = [a[best], a[i]];
    const pivot = a[i][i];
    if (!pivot) throw Error('#NUM!');
    for (let j = i; j < 2 * size; j++) a[i][j] /= pivot;
    for (let k = 0; k < size; k++) {
      if (i === k) continue;
      const factor = a[k][i];
      for (let j = i; j < 2 * size; j++) a[k][j] -= factor * a[i][j];
    }
  }
  const out = a.map((r) => r.slice(size));
  if (out.some((r) => r.some((n) => !Number.isFinite(n)))) throw Error('#NUM!');
  return out;
}
