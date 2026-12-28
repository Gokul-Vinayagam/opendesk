import { ChangeSet } from '@tiptap/pm/changeset';
import { StepMap } from '@tiptap/pm/transform';
import type { Node } from '@tiptap/pm/model';
export function revisions(before: Node, after: Node) {
  if (before.eq(after)) return [];
  if (before.content.size + after.content.size > 200000)
    return [{ fromA: 0, toA: before.content.size, fromB: 0, toB: after.content.size }];
  const set = ChangeSet.create(before).addSteps(
    after,
    [new StepMap([0, before.content.size, after.content.size])],
    null,
  );
  const changes = set.changes.map(({ fromA, toA, fromB, toB }) => ({ fromA, toA, fromB, toB }));
  return changes.length
    ? changes
    : [{ fromA: 0, toA: before.content.size, fromB: 0, toB: after.content.size }];
}
export function resolveRevision(
  before: Node,
  after: Node,
  range: ReturnType<typeof revisions>[number],
  accept: boolean,
) {
  const { fromA, toA, fromB, toB } = range;
  const doc = accept
    ? before.replace(fromA, toA, after.slice(fromB, toB))
    : after.replace(fromB, toB, before.slice(fromA, toA));
  doc.check();
  return doc;
}
