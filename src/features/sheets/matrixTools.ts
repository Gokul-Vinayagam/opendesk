import type { Value } from './model';
type Matrix = Value[][];
const fail = (): never => {
  throw Error('#VALUE!');
};
export function matrixTools(
  name: string,
  args: string[],
  read: (ref: string) => Matrix,
  charge: (n: number) => void,
): Matrix {
  const a = read(args[0]);
  if (name === 'MUNIT') {
    const n = Number(a[0][0]);
    if (args.length !== 1 || a.length !== 1 || a[0].length !== 1 || !Number.isInteger(n) || n < 1)
      return fail();
    charge(n * n);
    return Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => Number(i === j)),
    );
  }
  if (name === 'TRIMRANGE') {
    const x = args[1] || '3',
      y = args[2] || '3';
    if (args.length > 3 || ![x, y].every((s) => /^[0-3]$/.test(s))) return fail();
    let top = 0,
      left = 0,
      end = a.length,
      right = a[0].length;
    const empty = (row: Value[]) => row.every((v) => v === '');
    if (+x & 1) while (top < end && empty(a[top])) top++;
    if (+x & 2) while (top < end && empty(a[end - 1])) end--;
    if (+y & 1) while (left < right && a.every((r) => r[left] === '')) left++;
    if (+y & 2) while (left < right && a.every((r) => r[right - 1] === '')) right--;
    if (top === end || left === right) throw Error('#CALC!');
    return a.slice(top, end).map((r) => r.slice(left, right));
  }
  if (args.length !== 2) return fail();
  const b = read(args[1]);
  const numeric = (v: Value): v is number => typeof v === 'number';
  if (name === 'FREQUENCY') {
    const bins = b.flat().filter(numeric);
    if (bins.some((n, i) => i > 0 && n < bins[i - 1])) return fail();
    charge(bins.length + 1);
    const counts = Array.from({ length: bins.length + 1 }, () => [0]);
    for (const v of a.flat().filter(numeric)) {
      let lo = 0,
        hi = bins.length;
      while (lo < hi) {
        const m = (hi + lo) >>> 1;
        if (v <= bins[m]) hi = m;
        else lo = m + 1;
      }
      counts[lo][0]++;
    }
    return counts;
  }
  const m = a[0].length,
    cols = b[0].length;
  if (m !== b.length || !a.flat().every(numeric) || !b.flat().every(numeric)) return fail();
  charge(a.length * cols);
  if (a.length * cols * m > 2000000) throw Error('#LIMIT!');
  charge(Math.ceil((a.length * cols * m) / 40));
  return a.map((r) =>
    Array.from({ length: cols }, (_, j) => {
      let v = 0;
      for (let k = 0; k < m; k++) v += Number(r[k]) * Number(b[k][j]);
      return Number.isFinite(v) ? v : '#NUM!';
    }),
  );
}
