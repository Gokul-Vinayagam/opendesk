import { it, expect } from 'vitest';
import { transitions, frames } from '../src/features/slides/transitions';
import { deck, readDeck } from '../src/features/slides/model';
it('round-trips distinct transition frames, including older projects without duration', () => {
  const d = deck();
  expect(readDeck(JSON.stringify(d))).toEqual(d);
  const presets = transitions.filter((t) => t !== 'none');
  expect(presets).toHaveLength(64);
  expect(new Set(presets.map((t) => JSON.stringify(frames(t)))).size).toBe(presets.length);
  for (const t of presets) {
    d.slides[0].transition = t;
    d.slides[0].duration = 1.4;
    expect(readDeck(JSON.stringify(d))).toEqual(d);
  }
  expect(frames('none')).toEqual([]);
  d.slides[0].duration = 30;
  expect(() => readDeck(JSON.stringify(d))).toThrow();
});
it('round trips easing and rejects unrecognized timing curves', () => {
  const d = deck();
  d.slides[0].items[0].animation = {
    effect: 'spring',
    duration: 1,
    trigger: 'auto',
    delay: 0,
    easing: 'ease-out',
  };
  expect(readDeck(JSON.stringify(d))).toEqual(d);
  expect(() => readDeck(JSON.stringify(d).replace('ease-out', 'broken'))).toThrow();
});
