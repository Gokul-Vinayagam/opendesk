import type { Slide } from './model';
export const clickSteps = (s: Slide) =>
  s.items.filter((o) => o.animation?.trigger === 'click').length;
export function activeObject(s: Slide, index: number, step: number) {
  return (
    s.items[index].animation?.trigger !== 'click' ||
    s.items.slice(0, index + 1).filter((o) => o.animation?.trigger === 'click').length <= step
  );
}
