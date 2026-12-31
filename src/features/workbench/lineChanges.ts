export type Change = { left: number; right: number; before: string[]; after: string[] };
function positions(lines: string[]) {
  const at = new Map<string, number>();
  lines.forEach((line, i) => {
    if (line.trim()) at.set(line, at.has(line) ? -1 : i);
  });
  return at;
}
// Longest ordered chain of unique lines. Ambiguous runs stay together instead
// of guessing which repeated line an author meant to edit.
export function lineChanges(local: string[], device: string[]) {
  const a = positions(local),
    b = positions(device);
  const chain: number[] = [],
    prev = new Map<number, number>();
  for (const [line, i] of a) {
    const j = b.get(line) ?? -1;
    if (i < 0 || j < 0) continue;
    let lo = 0,
      hi = chain.length;
    while (lo < hi) {
      const mid = (hi + lo) >> 1;
      if (chain[mid] < j) lo = mid + 1;
      else hi = mid;
    }
    prev.set(j, chain[lo - 1] ?? -1);
    chain[lo] = j;
  }
  const anchors: number[] = [];
  for (let j = chain.at(-1) ?? -1; j >= 0; j = prev.get(j) ?? -1) anchors.push(j);
  const changes: Change[] = [];
  let x = 0,
    y = 0;
  for (const j of [...anchors.reverse(), device.length]) {
    const i = j === device.length ? local.length : a.get(device[j])!;
    while (x < i && y < j && local[x] === device[y]) {
      x++;
      y++;
    }
    let end = i,
      stop = j;
    while (end > x && stop > y && local[end - 1] === device[stop - 1]) {
      end--;
      stop--;
    }
    if (end > x || stop > y)
      changes.push({
        left: x,
        right: y,
        before: local.slice(x, end),
        after: device.slice(y, stop),
      });
    x = i + 1;
    y = j + 1;
  }
  return changes;
}
export function mergedLines(local: string[], changes: Change[], incoming: Set<number>) {
  const output: string[] = [];
  let at = 0;
  changes.forEach((c, i) => {
    output.push(...local.slice(at, c.left), ...(incoming.has(i) ? c.after : c.before));
    at = c.left + c.before.length;
  });
  return output.concat(local.slice(at)).join('\n');
}
