import type { Slide, Item } from './model';
export function sequence(s: Slide, mode: string): Slide {
  const sorted = s.items
    .slice()
    .sort((a, b) =>
      mode === 'horizontal'
        ? a.x - b.x || a.y - b.y
        : mode === 'center'
          ? Math.hypot(a.x + a.width / 2 - 640, a.y + a.height / 2 - 360) -
            Math.hypot(b.x + b.width / 2 - 640, b.y + b.height / 2 - 360)
          : a.y - b.y || a.x - b.x,
    );
  if (mode === 'reverse') sorted.reverse();
  const effects = ['soft landing', 'arc in', 'film reveal', 'fade'] as const;
  const order = new Map(sorted.map((o, i) => [o, i]));
  return {
    ...s,
    items: s.items.map((o) => {
      if (mode === 'clear') return { ...o, animation: undefined };
      const index = order.get(o)!;
      const animation: Item['animation'] = {
        order: index,
        effect: mode === 'gentle' ? 'fade' : effects[index % effects.length],
        trigger:
          mode === 'together' && index > 0
            ? 'with'
            : mode === 'manual'
              ? 'click'
              : index === 0
                ? 'auto'
                : 'after',
        duration: mode === 'gentle' ? 0.3 : 0.55,
        delay: mode === 'together' ? 0 : index && mode !== 'manual' ? 0.1 : 0,
        easing: 'ease-out',
      };
      return { ...o, animation };
    }),
  };
}
