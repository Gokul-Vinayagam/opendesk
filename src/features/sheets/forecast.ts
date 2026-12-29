import type { Value } from './model';
import { flag } from './advancedArrays';
import type { ArrayContext } from './arrayInput';
// Single-predictor least squares. Center around the sample means when an intercept is enabled.
export function forecast(
  name: string,
  args: string[],
  range: (s: string) => Value[][],
  charge: ArrayContext['charge'],
) {
  if (args.length > 4 || !args[0]) throw Error('#VALUE!');
  const exponential = name === 'GROWTH',
    intercept = !args[3] || flag(args[3]);
  function vector(input: Value[][]) {
    if (input.length > 1 && input[0].length !== 1) throw Error('#VALUE!');
    return input.flat().map((x) => {
      if (typeof x !== 'number' || !Number.isFinite(x)) throw Error('#VALUE!');
      return x;
    });
  }
  const source = range(args[0]);
  const y = vector(source).map((v) => {
    if (!exponential) return v;
    if (v <= 0) throw Error('#NUM!');
    return Math.log(v);
  });
  const known = args[1] ? range(args[1]) : source.map((row, i) => row.map((_, j) => i + j + 1));
  const x = vector(known);
  if (x.length !== y.length) throw Error('#REF!');
  const mean = (values: number[]) =>
    intercept ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  const mx = mean(x),
    my = mean(y);
  let sum = 0,
    cross = 0;
  x.forEach((v, i) => {
    sum += (v - mx) ** 2;
    cross += (v - mx) * (y[i] - my);
  });
  if (!sum) throw Error('#DIV/0!');
  const slope = cross / sum;
  const next = args[2] ? range(args[2]) : known;
  charge(next.length * next[0].length);
  return next.map((row) =>
    row.map((v) => {
      if (typeof v !== 'number') throw Error('#VALUE!');
      const estimate = my + slope * (v - mx),
        result = exponential ? Math.exp(estimate) : estimate;
      if (!Number.isFinite(result)) throw Error('#NUM!');
      return result;
    }),
  );
}
