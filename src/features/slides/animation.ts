import type { Slide } from './model';
export function animationSequence(s: Slide) {
  return s.items
    .map((o, index) => ({ o, index }))
    .filter((v) => v.o.animation)
    .sort(
      (a, b) =>
        (a.o.animation!.order ?? a.index) - (b.o.animation!.order ?? b.index) || a.index - b.index,
    )
    .map((v) => v.o);
}
export const clickSteps = (s: Slide) =>
  animationSequence(s).filter((o) => o.animation?.trigger === 'click').length;
export type Cue = { step: number; start: number; end: number };
export function buildCues(s: Slide) {
  let step = 0;
  let previous: Cue = { step: 0, start: 0, end: 0 };
  const cues = new Map<string, Cue>();
  for (const object of animationSequence(s)) {
    const a = object.animation!;
    let group = previous.step,
      base = 0;
    if (a.trigger === 'click') group = ++step;
    else if (a.trigger === 'auto') group = 0;
    else if (a.trigger === 'with') base = previous.start;
    else base = previous.end;
    const start = base + a.delay;
    previous = { step: group, start, end: start + a.duration };
    cues.set(object.id, previous);
  }
  return cues;
}
export function activeObject(s: Slide, index: number, step: number) {
  return (buildCues(s).get(s.items[index].id)?.step ?? 0) <= step;
}
export function reorderAnimation(s: Slide, id: string, delta: number): Slide {
  const order = animationSequence(s).map((o) => o.id),
    index = order.indexOf(id),
    target = index + delta;
  if (index < 0 || target < 0 || target >= order.length) return s;
  [order[index], order[target]] = [order[target], order[index]];
  return {
    ...s,
    items: s.items.map((o) =>
      o.animation ? { ...o, animation: { ...o.animation, order: order.indexOf(o.id) } } : o,
    ),
  };
}
