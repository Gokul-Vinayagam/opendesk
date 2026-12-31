type Run = { index: number; text: string; name: string; numeric?: boolean };
export function adjacent(a: Element, b: Element) {
  const left = a.parentElement,
    right = b.parentElement;
  if (!left || !right || a.namespaceURI !== b.namespaceURI) return false;
  if (left === right) return a.nextElementSibling === b;
  if (
    left.nextElementSibling !== right ||
    a.nextElementSibling ||
    left.parentElement?.localName !== 'p'
  )
    return false;
  const prior = b.previousElementSibling;
  if (prior && (prior.localName !== 'rPr' || prior.previousElementSibling)) return false;
  // Hyperlinks and click actions can live on individual DrawingML runs.
  return ![left, right].some(
    (r) =>
      r.getElementsByTagNameNS('*', 'hlinkClick').length ||
      r.getElementsByTagNameNS('*', 'hlinkMouseOver').length,
  );
}
export function groupRuns(runs: Run[], nodes?: Element[]) {
  const groups: Run[][] = [];
  for (const [i, r] of runs.entries()) {
    const prev = runs[i - 1];
    if (nodes && prev && prev.index + 1 === r.index && adjacent(nodes[prev.index], nodes[r.index]))
      groups[groups.length - 1].push(r);
    else groups.push([r]);
  }
  return groups;
}
// Walk both lists once. Every untouched substring stays in the same XML text node.
export function replaceGroup(
  group: Run[],
  edits: Map<number, string>,
  pattern: RegExp,
  replacement: string | ((match: RegExpMatchArray) => string),
  charge: () => void,
) {
  const parts = group.map((r) => edits.get(r.index) ?? r.text);
  const before = parts.join('');
  let count = 0,
    idx = 0,
    base = 0,
    consumed = 0;
  const result = parts.map(() => '');
  for (const match of before.matchAll(pattern)) {
    const value = typeof replacement === 'function' ? replacement(match) : replacement;
    if (match[0] === value) continue;
    charge();
    count++;
    const at = match.index,
      end = at + match[0].length;
    while (idx < parts.length && base + parts[idx].length <= at) {
      result[idx] += parts[idx].slice(consumed);
      base += parts[idx++].length;
      consumed = 0;
    }
    result[idx] += parts[idx].slice(consumed, at - base) + value;
    while (base + parts[idx].length < end) {
      base += parts[idx++].length;
    }
    consumed = end - base;
  }
  if (!count) return;
  for (; idx < parts.length; idx++) {
    result[idx] += parts[idx].slice(consumed);
    consumed = 0;
  }
  const indices: number[] = [];
  for (const [i, r] of group.entries()) {
    if (result[i] === parts[i]) continue;
    indices.push(r.index);
    if (result[i] === r.text) edits.delete(r.index);
    else edits.set(r.index, result[i]);
  }
  if (!indices.length) return;
  return { count, before, after: result.join(''), indices };
}
