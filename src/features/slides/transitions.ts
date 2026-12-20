const move = (x: number, y: number) => ({ transform: `translate(${x}%,${y}%)` });
const wipe = (edges: string) => ({ clipPath: `inset(${edges})` });
const tilt = (axis: string, angle: number) => ({
  transform: `perspective(1200px) rotate${axis}(${angle}deg)`,
  opacity: 0,
});
const presets = {
  none: {},
  fade: { opacity: 0 },
  push: move(100, 0),
  'push right': move(-100, 0),
  'push up': move(0, 100),
  'push down': move(0, -100),
  'diagonal up left': move(100, 100),
  'diagonal up right': move(-100, 100),
  'diagonal down left': move(100, -100),
  'diagonal down right': move(-100, -100),
  'wipe left': wipe('0 0 0 100%'),
  'wipe right': wipe('0 100% 0 0'),
  'wipe up': wipe('100% 0 0 0'),
  'wipe down': wipe('0 0 100% 0'),
  'split vertical': wipe('0 50% 0 50%'),
  'split horizontal': wipe('50% 0 50% 0'),
  'box open': wipe('50%'),
  'corner top left': wipe('0 100% 100% 0'),
  'corner top right': wipe('0 0 100% 100%'),
  'corner bottom left': wipe('100% 100% 0 0'),
  'corner bottom right': wipe('100% 0 0 100%'),
  zoom: { transform: 'scale(.75)', opacity: 0 },
  'zoom out': { transform: 'scale(1.5)', opacity: 0 },
  'spin left': { transform: 'rotate(90deg) scale(.2)', opacity: 0 },
  'spin right': { transform: 'rotate(-90deg) scale(.2)', opacity: 0 },
  'flip left': tilt('Y', 90),
  'flip right': tilt('Y', -90),
  'flip up': tilt('X', 90),
  'flip down': tilt('X', -90),
  iris: { clipPath: 'circle(0% at 50% 50%)' },
  'spotlight left': { clipPath: 'circle(0% at 0% 50%)' },
  'spotlight right': { clipPath: 'circle(0% at 100% 50%)' },
  focus: { filter: 'blur(16px)', opacity: 0 },
  desaturate: { filter: 'grayscale(100%)', opacity: 0.3 },
} satisfies Record<string, Keyframe>;
export type Transition = keyof typeof presets;
export const transitions = Object.keys(presets) as Transition[];
export function frames(name: Transition): Keyframe[] {
  if (name === 'none') return [];
  const first: Keyframe = presets[name];
  const end: Keyframe = {};
  if (first.clipPath)
    end.clipPath = String(first.clipPath).startsWith('circle')
      ? String(first.clipPath).replace('circle(0%', 'circle(150%')
      : 'inset(0)';
  if (first.transform) end.transform = 'none';
  if (first.filter) end.filter = 'none';
  if (first.opacity !== undefined) end.opacity = 1;
  return [first, end];
}
export function playTransition(page: HTMLElement, name: Transition, seconds = 0.4) {
  if (name === 'none' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  return page.animate(frames(name), {
    duration: seconds * 1000,
    easing: 'cubic-bezier(.22,.68,.26,1)',
  });
}
