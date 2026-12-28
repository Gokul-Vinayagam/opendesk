import { expect, it } from 'vitest';
import {
  blend,
  storyboard,
  frameTimes,
  blends,
  type MovieOptions,
} from '../src/features/slides/movie';
import { deck, slide, item } from '../src/features/slides/model';
const settings: MovieOptions = {
  format: 'gif',
  loop: true,
  seconds: 2,
  steps: true,
  transition: 'Wipe',
  timed: true,
};
it('renders visible slides in click order including masters without changing the source', () => {
  const d = deck();
  d.master = [item('ellipse')];
  const s = d.slides[0];
  s.advance = 1.5;
  const first = item(),
    second = item();
  first.animation = { effect: 'slide', delay: 0, duration: 0.3, trigger: 'click' };
  second.animation = { ...first.animation, trigger: 'after' };
  s.items.push(first, second);
  d.slides.push(
    { ...slide(), hidden: true, items: [item('video')] },
    { ...slide(), hideMaster: true },
  );
  const before = JSON.stringify(d);
  const { scenes, total, media } = storyboard(d, settings);
  expect(media).toBe(false);
  expect(scenes.map((f) => [f.number, f.slide.items.length, f.transition])).toEqual([
    [1, 2, 'Cut'],
    [1, 4, 'Fade'],
    [3, 0, 'Wipe'],
  ]);
  expect(total).toBe(5000);
  expect(storyboard(d, { ...settings, steps: false, timed: false }).total).toBe(4000);
  expect(JSON.stringify(d)).toBe(before);
});
it('limits duration and excludes a blank pre-click frame', () => {
  const d = deck();
  const s = d.slides[0];
  s.items[0].animation = { effect: 'zoom', trigger: 'click', delay: 0, duration: 1 };
  expect(storyboard(d, settings).scenes).toHaveLength(1);
  s.advance = 121;
  expect(() => storyboard(d, settings)).toThrow('2 minutes');
  expect(storyboard(d, { ...settings, format: 'avc' }).total).toBe(121000);
  s.hidden = true;
  expect(() => storyboard(d, settings)).toThrow('Unhide');
});
it('preserves total frame timing for GIF and MP4 with different transitions', () => {
  for (const effect of blends)
    for (const ms of [1000, 1300, 4200, 15700, 60000])
      for (const gif of [true, false]) {
        const times = frameTimes(ms, effect, gif);
        expect(times.reduce((a, b) => a + b, 0)).toBe(ms);
        expect(times.every((n) => n >= 50 && n % 10 === 0)).toBe(true);
        if (!gif) expect(times.at(-2)).toBe(times.at(-1));
      }
});
it('blends RGBA pixels, preserves row boundaries and slides in the next image', () => {
  const row = (...a: number[]) => new Uint8ClampedArray(a.flatMap((v) => [v, v, v, 255]));
  const prev = row(10, 20, 30, 40),
    next = row(50, 60, 70, 80);
  expect(blend(prev, next, 2, 'Wipe', 0.5)).toEqual(row(50, 20, 70, 40));
  expect(blend(prev, next, 2, 'Fade', 0.5)).toEqual(row(30, 40, 50, 60));
  expect(blend(prev, next, 2, 'Push', 0.5)).toEqual(row(20, 50, 40, 70));
});
