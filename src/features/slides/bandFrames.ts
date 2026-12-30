// Each band returns to a common edge, so gaps remain transparent while the polygon grows.
export function bandFrames(name: string): Keyframe[] {
  const split = name.startsWith('split'),
    vertical = name.includes('vertical');
  const bars = name.startsWith('random');
  const count = split ? 2 : bars ? 16 : 10;
  return Array.from({ length: 17 }, (_, i) => {
    const points: string[] = [];
    const point = (x: number, y: number) =>
      points.push(vertical ? y + '% ' + x + '%' : x + '% ' + y + '%');
    for (let k = 0; k < count; k++) {
      const top = (100 * k) / count,
        bottom = (100 * (k + 1)) / count;
      const t = i / 16;
      if (split || bars) {
        const progress = split ? t : Math.min(1, Math.max(0, t * 2 - ((k * 7) % 16) / 16));
        const reverse = split && k === 1;
        const a = reverse ? bottom - (bottom - top) * progress : top;
        const b = reverse ? bottom : top + (bottom - top) * progress;
        point(0, a);
        point(100, a);
        point(100, b);
        point(0, b);
      } else {
        const up = name.includes('up'),
          left = name.includes('left');
        const length = 100 * Math.min(1, Math.max(0, 2 * t - (up ? count - 1 - k : k) / count));
        const start = left ? 100 : 0,
          end = left ? 100 - length : length;
        point(start, top);
        point(end, top);
        point(end, bottom);
        point(start, bottom);
      }
    }
    return { clipPath: 'polygon(' + points.join(',') + ')', offset: i / 16 };
  });
}
