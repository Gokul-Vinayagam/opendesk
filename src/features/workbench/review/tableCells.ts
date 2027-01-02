import type { WriterNode } from '../../writer/model';
import { lineChanges } from '../lineChanges';
import type { Review } from './plan';

// Never splice rows or spans from a different grid. A structural difference
// falls back to the existing whole-block choice.
function layout(node: WriterNode) {
  if (node.type !== 'table' || !node.content?.length) return;
  return JSON.stringify({
    ...node,
    content: node.content.map((row) => ({
      ...row,
      content: row.content?.map((cell) => ({ ...cell, content: undefined })),
    })),
  });
}
export function tableCells(
  r: Review,
  a: WriterNode,
  b: WriterNode,
  label: string,
  describe: (v: WriterNode) => string,
) {
  const grid = layout(a);
  if (!grid) return;
  if (grid !== layout(b)) return rowChanges(r, a, b, label, describe);
  const content = a.content!.map((row, i) => ({
    ...row,
    content: row.content?.map((cell, j) => {
      const other = b.content![i].content![j];
      if (JSON.stringify(cell) === JSON.stringify(other)) return cell;
      const before = describe(cell),
        after = describe(other);
      return r.add(
        label + ' · Row ' + (i + 1) + ' · Cell ' + (j + 1),
        before,
        after,
        before === after ? ['format or object'] : [],
      )
        ? other
        : cell;
    }),
  }));
  return { ...a, content };
}

// Only splice complete, unmerged rows with identical cell and row formatting.
// Require a shared row as an anchor so unrelated tables stay atomic.
function rowChanges(
  r: Review,
  a: WriterNode,
  b: WriterNode,
  label: string,
  describe: (v: WriterNode) => string,
) {
  const x = a.content,
    y = b.content;
  if (
    !x?.length ||
    !y?.length ||
    x.length === y.length ||
    b.type !== 'table' ||
    JSON.stringify({ ...a, content: undefined }) !== JSON.stringify({ ...b, content: undefined })
  )
    return;
  const shape = (row: WriterNode) => layout({ type: 'table', content: [row] });
  const first = shape(x[0]);
  if (
    [...x, ...y].some(
      (row) =>
        row.type !== 'tableRow' ||
        !row.content?.length ||
        shape(row) !== first ||
        row.content.some(
          (c) =>
            c.type !== 'tableCell' ||
            (c.attrs?.rowspan ?? 1) !== 1 ||
            (c.attrs?.colspan ?? 1) !== 1,
        ),
    )
  )
    return;
  const left = x.map((v) => JSON.stringify(v)),
    right = y.map((v) => JSON.stringify(v));
  const known = new Set(left);
  if (!right.some((v) => known.has(v))) return;
  const changes = lineChanges(left, right);
  // Mixed replacements can hide moves. Keep the table atomic in that case.
  if (
    changes.some((c) => c.before.length && c.after.length) ||
    (changes.some((c) => c.before.length) && changes.some((c) => c.after.length))
  )
    return;
  const content: WriterNode[] = [];
  let pos = 0;
  for (const c of changes) {
    for (; pos < c.left; pos++) content.push(x[pos]);
    const insert = !!c.after.length;
    const source = insert ? y : x;
    const start = insert ? c.right : c.left;
    for (let i = 0; i < (insert ? c.after : c.before).length; i++) {
      const row = source[start + i],
        text = row.content!.map(describe).join(' | ');
      const take = r.add(
        label + (insert ? ' · Insert row ' : ' · Delete row ') + (start + i + 1),
        insert ? '' : text,
        insert ? text : '',
      );
      if (take === insert) content.push(row);
    }
    pos += c.before.length;
  }
  return { ...a, content: content.concat(x.slice(pos)) };
}
