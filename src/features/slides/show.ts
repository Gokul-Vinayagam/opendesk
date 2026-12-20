import type { Deck } from './model';
export const showOrder = (deck: Deck) => deck.slides.flatMap((s, i) => (s.hidden ? [] : [i]));
export function nextPosition(
  order: number[],
  position: number,
  step: number,
  steps: number,
  loop: boolean,
) {
  if (step < steps) return { position, step: step + 1 };
  if (position + 1 < order.length) return { position: position + 1, step: 0 };
  if (loop && (order.length > 1 || steps > 0)) return { position: 0, step: 0 };
}
