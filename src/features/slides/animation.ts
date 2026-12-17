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
export function activeObject(s: Slide, index: number, step: number) {
  const o = s.items[index];
  return (
    o.animation?.trigger !== 'click' ||
    animationSequence(s)
      .filter((v) => v.animation?.trigger === 'click')
      .findIndex((v) => v.id === o.id) < step
  );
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
