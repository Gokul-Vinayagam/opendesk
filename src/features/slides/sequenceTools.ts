import type { Slide, Item } from './model';
export function sequence(s: Slide, mode: string): Slide {
  const sorted = s.items.slice().sort((a, b) => a.y - b.y || a.x - b.x);
  const effects = ['soft landing', 'arc in', 'film reveal', 'fade'] as const;
  return {
    ...s,
    items: s.items.map((o) => {
      if (mode === 'clear') return { ...o, animation: undefined };
      const index = sorted.indexOf(o);
      const animation: Item['animation'] = {
        order: index,
        effect: mode === 'gentle' ? 'fade' : effects[index % effects.length],
        trigger: mode === 'manual' ? 'click' : index === 0 ? 'auto' : 'after',
        duration: mode === 'gentle' ? 0.3 : 0.55,
        delay: index && mode !== 'manual' ? 0.1 : 0,
        easing: 'ease-out',
      };
      return { ...o, animation };
    }),
  };
}
