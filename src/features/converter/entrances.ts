import type { SlideItem } from './slideModel';
import { attribute, descendants } from './xml';

type Target = { id: string; start: number; duration: number; click: boolean };
// Only reconstruct a whole-object fade when the timing and target are unambiguous.
function apply(targets: Target[], items: Map<string, SlideItem>) {
  let group = false,
    last = 0,
    end = 0;
  for (const [order, t] of targets.entries()) {
    const obj = items.get(t.id);
    if (
      !obj ||
      obj.animation ||
      !Number.isFinite(t.start) ||
      !Number.isFinite(t.duration) ||
      t.duration < 0.1 ||
      t.duration > 30 ||
      order > 300
    )
      continue;
    if (t.click) group = true;
    const trigger = t.click ? 'click' : !group ? 'auto' : t.start >= end ? 'after' : 'with';
    const base = trigger === 'after' ? end : trigger === 'with' ? last : 0;
    const delay = Math.round((t.start - base) * 1000) / 1000;
    if (delay < 0 || delay > 30) continue;
    obj.animation = { trigger, delay, duration: t.duration, effect: 'fade', order };
    last = t.start;
    end = t.start + t.duration;
  }
}
export function pptxEntrances(doc: Document, items: Map<string, SlideItem>) {
  const targets: Target[] = [];
  for (const effect of descendants(doc, 'animEffect')) {
    if (effect.getAttribute('filter') !== 'fade' || effect.getAttribute('transition') !== 'in')
      continue;
    const node = effect.parentElement?.parentElement;
    const target = descendants(effect, 'spTgt')[0],
      duration = descendants(effect, 'cTn')[0];
    if (
      !node ||
      !target ||
      !duration ||
      target.children.length ||
      attribute(node, 'presetClass') !== 'entr'
    )
      continue;
    const kind = attribute(node, 'nodeType');
    if (!['clickEffect', 'withEffect', 'afterEffect'].includes(kind)) continue;
    const cond = descendants(node, 'cond')[0];
    targets.push({
      id: attribute(target, 'spid'),
      start: cond ? Number(attribute(cond, 'delay')) / 1000 : 0,
      duration: Number(attribute(duration, 'dur')) / 1000,
      click: kind === 'clickEffect',
    });
  }
  apply(targets, items);
}
export function odpEntrances(page: Element, items: Map<string, SlideItem>) {
  const targets: Target[] = [];
  for (const effect of descendants(page, 'transitionFilter')) {
    const node = effect.parentElement;
    if (
      !node ||
      attribute(effect, 'type') !== 'fade' ||
      attribute(node, 'preset-class') !== 'entrance'
    )
      continue;
    const start = attribute(node, 'begin') || '0s',
      duration = attribute(effect, 'dur');
    if (![start, duration].every((t) => /^\d+(?:\.\d+)?s$/.test(t))) continue;
    targets.push({
      id: attribute(effect, 'targetElement'),
      start: parseFloat(start),
      duration: parseFloat(duration),
      click: attribute(node, 'node-type') === 'on-click',
    });
  }
  apply(targets, items);
}
