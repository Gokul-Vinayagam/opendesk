import { address, rangeOf, scalar, type Sheet } from '../model';
import { allowed } from '../operations';
export const examples = {
  py: 'for i in range(1, 6):\n    sheet[f"A{i}"] = i * 10\n    sheet[f"B{i}"] = sheet[f"A{i}"] / 2',
  bas: 'For i = 1 To 5\n  Cells(i, 1).Value = i * 10\n  Cells(i, 2).Value = Cells(i, 1).Value / 2\nNext i',
};
function invalid(): never {
  throw Error('Unsupported expression. Check the example for valid syntax.');
}
export function script(s: Sheet, source: string, ext: 'py' | 'bas') {
  if (source.length > 25000) throw Error('Use at most 25,000 characters.');
  const py = ext === 'py',
    out: Record<string, string> = {};
  const lines = source
    .split(/\r?\n/)
    .filter((l) => l.trim() && !l.trim().startsWith(py ? '#' : "'"));
  let writes = 0,
    bytes = 0;
  const loop = py
    ? /^for i in range\(\s*(\d+)\s*,\s*(\d+)\s*\):$/
    : /^For\s+i\s*=\s*(\d+)\s+To\s+(\d+)$/i;
  const header = lines[0]?.match(loop);
  const start = header ? Number(header[1]) : 1,
    stop = header ? Number(header[2]) - (py ? 1 : 0) : 1;
  if (header) {
    lines.shift();
    if (!py && !/^Next\s+i$/i.test(lines.pop()?.trim() ?? ''))
      throw Error('End the loop with Next i.');
  }
  if (!lines.length || start > stop || stop > 50000 || (stop - start + 1) * lines.length > 1000)
    throw Error('Use 1 to 1,000 assignments in rows 1–50,000.');
  const pattern = py
    ? /^sheet\[(?:"([A-Z]{1,3}\d+)"|f"([A-Z]{1,3})\{i\}")\]/
    : /^(?:Range\("([A-Z]{1,3}\d+)"\)|Cells\(\s*(i|\d+)\s*,\s*(\d+)\s*\))\.Value/i;
  for (let i = start; i <= stop; i++) {
    for (const line of lines) {
      if (line.length > 1024 || (py && !!header !== /^\s/.test(line)))
        throw Error('Check indentation and keep each line under 1,024 characters.');
      let rest = line.trim();
      const take = (re: RegExp) => {
        const m = rest.match(re);
        if (m) rest = rest.slice(m[0].length).trimStart();
        return m;
      };
      const ref = () => {
        const m = take(pattern) ?? invalid();
        if (!header && m[2] && (py || /^i$/i.test(m[2]))) invalid();
        let key = m[1]?.toUpperCase();
        if (!key) {
          if (py) key = m[2] + i;
          else {
            const row = /^i$/i.test(m[2]) ? i : +m[2],
              col = +m[3];
            if (row < 1 || col < 1 || row > 50000 || col > 1000) invalid();
            key = address(row - 1, col - 1);
          }
        }
        rangeOf(key);
        return key;
      };
      const key = ref();
      if (!take(/^=/)) invalid();
      function atom(): number {
        if (take(/^-/)) return -atom();
        if (take(/^\(/)) {
          const n = sum();
          if (!take(/^\)/)) invalid();
          return n;
        }
        if (header && take(py ? /^i\b/ : /^i\b/i)) return i;
        const number = take(/^(?:\d+(?:\.\d*)?|\.\d+)/);
        if (number) return Number(number[0]);
        const k = ref(),
          value = scalar(out[k] ?? s.cells[k]?.input ?? '');
        if (typeof value !== 'number')
          throw Error(k + ' must contain a number, without a formula.');
        return value;
      }
      function product() {
        let n = atom();
        for (let op = take(/^[*/]/); op; op = take(/^[*/]/))
          n = op[0] === '*' ? n * atom() : n / atom();
        return n;
      }
      function sum() {
        let n = product();
        for (let op = take(/^[+-]/); op; op = take(/^[+-]/))
          n = op[0] === '+' ? n + product() : n - product();
        return n;
      }
      const str = take(/^"([^"\\]*)"/);
      const result = str ? str[1] : sum();
      if (rest || (typeof result === 'number' && !Number.isFinite(result))) invalid();
      const value =
        typeof result === 'string' && /^[=']/.test(result) ? "'" + result : String(result);
      if (++writes > 1000 || (bytes += value.length) > 500000) invalid();
      allowed(s, key, value);
      out[key] = value;
    }
  }
  return out;
}
