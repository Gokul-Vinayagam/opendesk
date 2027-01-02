import { pptxFrame } from './pptxFrame';
import type { Deck, Slide } from './model';
import { visibleSlide } from './master';
import { buildCues, clickSteps } from './animation';
import { isMedia } from './media';

export const blends = ['Cut', 'Fade', 'Wipe', 'Push'] as const;
export type Blend = (typeof blends)[number];
export type Format = 'gif' | 'avc' | 'vp9';
export type MovieOptions = {
  format: Format;
  seconds: number;
  timed: boolean;
  steps: boolean;
  transition: Blend;
  loop: boolean;
};
export type Scene = { slide: Slide; number: number; duration: number; transition: Blend };
export type MovieSize = { width: number; height: number };
export type MovieRequest =
  | { type: 'probe'; size: MovieSize }
  | {
      type: 'frame';
      size: MovieSize;
      pixels: Uint8ClampedArray<ArrayBuffer>;
      options: MovieOptions;
      duration: number;
      transition: Blend;
      last: boolean;
    };
export type MovieReply = { codec?: Format; error?: string; result?: ArrayBuffer };
export function dimensions(format: Format, deck: Pick<Deck, 'widthInches' | 'heightInches'> = {}) {
  const { width, height } = pptxFrame(deck);
  const factor =
    Math.min(1280 / Math.max(width, height), 720 / Math.min(width, height)) /
    (format === 'gif' ? 2 : 1);
  const even = (v: number) => 2 * Math.round((v * factor) / 2);
  return { width: even(width), height: even(height) };
}
export function storyboard(deck: Deck, options: MovieOptions) {
  const scenes: Scene[] = [];
  let total = 0;
  const gif = options.format === 'gif';
  let media = false;
  if (!Number.isFinite(options.seconds) || options.seconds < 1 || options.seconds > 60)
    throw new Error('Choose 1–60 seconds per step.');
  const frame = pptxFrame(deck);
  for (const [index, source] of deck.slides.entries()) {
    if (source.hidden) continue;
    const s = visibleSlide(deck, source);
    if (deck.restoreFrame) s.items.forEach(frame.position);
    if (s.items.some(isMedia)) media = true;
    const count = options.steps ? clickSteps(s) : 0;
    const cues = buildCues(s);
    for (let i = 0; i <= count; i++) {
      const items = count ? s.items.filter((o) => (cues.get(o.id)?.step ?? 0) <= i) : s.items;
      if (!items.length && i < count) continue;
      const duration =
        100 * Math.round((options.timed ? (s.advance ?? options.seconds) : options.seconds) * 10);
      const transition = scenes.length
        ? i && options.transition !== 'Cut'
          ? 'Fade'
          : options.transition
        : 'Cut';
      scenes.push({
        slide: { ...s, items, hideMaster: true },
        number: index + 1,
        duration,
        transition,
      });
      total += duration;
      if (total > (gif ? 120000 : 600000) || scenes.length > (gif ? 100 : 240))
        throw new Error(
          gif
            ? 'GIF supports up to 2 minutes and 100 scenes. Shorten the timing or split the deck.'
            : 'MP4 supports up to 10 minutes and 240 scenes. Shorten the timing or split the deck.',
        );
    }
  }
  if (!scenes.length) throw new Error('Unhide a slide in Show to export.');
  return { scenes, total, media };
}
// Durations are centisecond-safe. The blend is included in each scene's duration.
export function frameTimes(ms: number, transition: Blend, gif: boolean) {
  const times: number[] = [];
  if (transition !== 'Cut') for (let i = 0; i < (gif ? 3 : 6); i++) times.push(gif ? 120 : 60);
  let left = ms - times.reduce((a, b) => a + b, 0);
  if (!gif) {
    // Short repeated stills keep seeking reliable. End with equal sample deltas for MP4 readers.
    while (left > 2000) {
      times.push(1000);
      left -= 1000;
    }
    times.push(left / 2, left / 2);
  } else times.push(left);
  return times;
}
export function blend(
  from: Uint8ClampedArray,
  to: Uint8ClampedArray,
  width: number,
  mode: Blend,
  amount: number,
) {
  const pixels = new Uint8ClampedArray(to.length);
  if (mode === 'Fade') {
    for (let i = 0; i < to.length; i++)
      pixels[i] = Math.round(from[i] + (to[i] - from[i]) * amount);
  } else {
    const stride = width * 4,
      split = Math.round(width * amount) * 4;
    for (let i = 0; i < to.length; i += stride) {
      if (mode === 'Push') {
        pixels.set(from.subarray(i + split, i + stride), i);
        pixels.set(to.subarray(i, i + split), i + stride - split);
      } else {
        pixels.set(to.subarray(i, i + split), i);
        pixels.set(from.subarray(i + split, i + stride), i + split);
      }
    }
  }
  return pixels;
}
