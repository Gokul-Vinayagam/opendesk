import { calculate } from '../formulas';
import { setCells } from '../operations';
import { rangeOf, type Book } from '../model';
export interface Trial {
  sheet: string;
  source: string;
  output: string;
  list: string;
  goal: boolean;
}
export function trials(b: Book, { sheet, source, output, list, goal }: Trial) {
  const t = b.sheets.find((s) => s.id === sheet);
  rangeOf(source);
  rangeOf(output);
  if (
    !t ||
    source.includes(':') ||
    output.includes(':') ||
    t.cells[source]?.input.startsWith('=') ||
    !t.cells[output]?.input.startsWith('=')
  )
    throw Error('Choose one input cell and one existing formula.');
  const inputs = list.split(',').map((x) => x.trim());
  if (inputs.length > 10 || inputs.some((v) => !v || !Number.isFinite(+v)))
    throw Error('Enter up to ten finite numbers.');
  const run = (value: string) =>
    calculate({
      ...b,
      sheets: b.sheets.map((s) => (s === t ? setCells(t, { [source]: value }) : s)),
    })[sheet][output];
  if (!goal) return inputs.map((x) => [x, String(run(x))]);
  if (inputs.length !== 3 || +inputs[1] >= +inputs[2])
    throw Error('Enter a target, a lower bound and a greater upper bound.');
  const [target, lo, hi] = inputs.map(Number);
  let left = lo,
    right = hi;
  function diff(x: number) {
    const n = run(String(x));
    if (typeof n !== 'number' || !Number.isFinite(n))
      throw Error('The output must stay numeric throughout the interval.');
    return n - target;
  }
  const start = diff(left),
    end = diff(right);
  if (start === 0) return [[String(left), String(target)]];
  if (end === 0) return [[String(right), String(target)]];
  if (Math.sign(start) === Math.sign(end))
    throw Error('The two bounds must give results on opposite sides of the target.');
  for (let i = 0; i < 55; i++) {
    const mid = left / 2 + right / 2,
      y = diff(mid);
    if (Math.abs(y) < 1e-9 * Math.max(1, Math.abs(target)))
      return [[String(mid), String(y + target)]];
    if (Math.sign(y) === Math.sign(start)) left = mid;
    else right = mid;
  }
  throw Error('No stable result found. Check for jumps or narrow the interval.');
}
