import { bandFrames } from './bandFrames';
import { wheelFrames } from './wheelFrames';
const move = (x: number, y: number) => ({ transform: `translate(${x}%,${y}%)` });
const wipe = (edges: string) => ({ clipPath: `inset(${edges})` });
const tilt = (axis: string, angle: number) => ({
  transform: `perspective(1200px) rotate${axis}(${angle}deg)`,
  opacity: 0,
});
const presets = {
  none: {},
  'split vertical inward': {},
  'split horizontal inward': {},
  'random bars vertical': {},
  'random bars horizontal': {},
  'strips up left': {},
  'strips up right': {},
  'strips down left': {},
  'strips down right': {},
  'soft landing': { opacity: 0, transform: 'translateY(-40%) scale(.92)' },
  'page turn': {
    transformOrigin: 'left center',
    transform: 'perspective(1500px) rotateY(-88deg)',
    opacity: 0,
  },
  'film reveal': { clipPath: 'inset(48% 30%)', filter: 'grayscale(100%)', opacity: 0.25 },
  'arc in': { transform: 'translate(-52%,18%) rotate(-18deg)', opacity: 0 },
  spring: { transform: 'scale(.38)', opacity: 0 },
  float: { transform: 'translateY(15%) rotate(4deg)', opacity: 0 },
  'swing in': { transform: 'perspective(900px) rotateY(65deg) translateX(-65%)', opacity: 0 },
  'camera pull': { transform: 'scale(1.75)', filter: 'blur(14px)', opacity: 0 },
  'rise and focus': { transform: 'translateY(24%)', filter: 'blur(8px)', opacity: 0.12 },
  curtain: wipe('12% 50% 12% 50%'),
  sunrise: { clipPath: 'circle(0% at 50% 100%)' },
  'light sweep': { filter: 'brightness(3) saturate(0)', opacity: 0 },
  fade: { opacity: 0 },
  morph: { opacity: 0.82 },
  ripple: { transform: 'scale(.88) skewX(9deg)', filter: 'blur(9px)', opacity: 0.08 },
  news: { transform: 'rotate(540deg) scale(.02)', opacity: 0.1 },
  diamond: { clipPath: 'polygon(50% 50%,50% 50%,50% 50%,50% 50%)' },
  wheel: {},
  'crawl in': { transform: 'translateY(32%)', opacity: 0 },
  dissolve: { opacity: 0.02, filter: 'contrast(4) blur(6px)' },
  blinds: {
    clipPath:
      'polygon(0% 0%,100% 0%,100% 0%,0% 0%,0% 25%,100% 25%,100% 25%,0% 25%,0% 50%,100% 50%,100% 50%,0% 50%,0% 75%,100% 75%,100% 75%,0% 75%)',
  },
  checkerboard: {
    clipPath:
      'polygon(0% 0%,50% 0%,50% 0%,50% 50%,100% 50%,100% 50%,50% 50%,50% 50%,0% 50%,0% 50%)',
  },
  appear: { opacity: 0.001 },
  'cover left': move(100, 0),
  'cover right': move(-100, 0),
  'cover up': move(0, 100),
  'cover down': move(0, -100),
  'vertical blinds': {},
  'vertical checkerboard': {},
  'wheel one spoke': {},
  'wheel two spokes': {},
  'wheel eight spokes': {},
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
  if (name.endsWith(' inward') || name.startsWith('random bars') || name.startsWith('strips '))
    return bandFrames(name);
  if (name === 'wheel' || name.startsWith('wheel '))
    return wheelFrames(
      name === 'wheel' ? 4 : name === 'wheel one spoke' ? 1 : name === 'wheel two spokes' ? 2 : 8,
    );
  if (name === 'vertical blinds' || name === 'vertical checkerboard') {
    return frames(name === 'vertical blinds' ? 'blinds' : 'checkerboard').map((f) => ({
      clipPath: String(f.clipPath).replace(/(-?[\d.]+%) (-?[\d.]+%)/g, '$2 $1'),
    }));
  }
  const first: Keyframe = presets[name];
  const end: Keyframe = {};
  if (first.clipPath)
    end.clipPath = String(first.clipPath).startsWith('circle')
      ? String(first.clipPath).replace('circle(0%', 'circle(150%')
      : 'inset(0)';
  if (name === 'diamond') end.clipPath = 'polygon(50% -50%,150% 50%,50% 150%,-50% 50%)';
  if (name === 'blinds')
    end.clipPath =
      'polygon(0% 0%,100% 0%,100% 25%,0% 25%,0% 25%,100% 25%,100% 50%,0% 50%,0% 50%,100% 50%,100% 75%,0% 75%,0% 75%,100% 75%,100% 100%,0% 100%)';
  if (name === 'checkerboard')
    end.clipPath =
      'polygon(0% 0%,50% 0%,100% 0%,100% 50%,100% 50%,100% 100%,50% 100%,50% 100%,0% 100%,0% 50%)';
  if (first.transform) end.transform = 'none';
  if (first.filter) end.filter = 'none';
  if (first.opacity !== undefined) end.opacity = 1;
  if (name.startsWith('cover '))
    return [
      { ...first, boxShadow: '0 0 32px rgba(0,0,0,.3)' },
      { ...end, boxShadow: '0 0 0 rgba(0,0,0,0)' },
    ];
  if (name === 'appear') return [{ opacity: 0, offset: 0 }, { opacity: 1, offset: 0.01 }, end];
  if (name === 'soft landing')
    return [
      first,
      { transform: 'translateY(3%)', opacity: 1, offset: 0.65 },
      { transform: 'translateY(-1%)', offset: 0.83 },
      end,
    ];
  if (name === 'arc in')
    return [
      first,
      { transform: 'translate(-20%,-12%) rotate(-6deg)', opacity: 0.85, offset: 0.5 },
      end,
    ];
  if (name === 'spring')
    return [
      first,
      { transform: 'scale(1.1)', opacity: 1, offset: 0.58 },
      { transform: 'scale(.96)', offset: 0.82 },
      end,
    ];
  if (name === 'float')
    return [first, { transform: 'translateY(-3%) rotate(-1deg)', opacity: 1, offset: 0.7 }, end];
  if (name === 'swing in')
    return [
      first,
      { transform: 'perspective(900px) rotateY(-8deg) translateX(2%)', opacity: 1, offset: 0.72 },
      end,
    ];
  if (name === 'ripple')
    return [
      first,
      { transform: 'scale(1.04) skewX(-4deg)', filter: 'blur(2px)', opacity: 0.85 },
      end,
    ];
  return [first, end];
}
export function playTransition(
  page: HTMLElement,
  name: Transition,
  seconds = 0.4,
  easing = 'cubic-bezier(.22,.68,.26,1)',
) {
  if (name === 'none' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  return page.animate(frames(name), {
    duration: seconds * 1000,
    easing,
  });
}
