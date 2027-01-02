import type { WriterNode } from '../../writer/model';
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
  if (!grid || grid !== layout(b)) return;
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
