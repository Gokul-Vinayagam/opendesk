import { pptxTiming } from './timingExport';
import { strFromU8, strToU8, zipSync } from 'fflate';
import { unpack } from '../converter/archive';
import { attribute, descendants, escapeXml } from '../converter/xml';
import type { Slide } from './model';
import type { Transition } from './transitions';

// Standard PresentationML transitions. Unmapped visual effects degrade to fade.
const effects: Partial<Record<Transition, string>> = {
  none: '',
  'split vertical inward': 'split orient="vert" dir="in"',
  'split horizontal inward': 'split orient="horz" dir="in"',
  'random bars horizontal': 'randomBar dir="horz"',
  'random bars vertical': 'randomBar dir="vert"',
  'strips up left': 'strips dir="lu"',
  'strips up right': 'strips dir="ru"',
  'strips down left': 'strips dir="ld"',
  'strips down right': 'strips dir="rd"',
  fade: 'fade',
  diamond: 'diamond',
  wheel: 'wheel spokes="4"',
  dissolve: 'dissolve',
  blinds: 'blinds dir="horz"',
  checkerboard: 'checker dir="horz"',
  appear: 'cut',
  news: 'newsflash',
  'cover left': 'cover dir="l"',
  'cover right': 'cover dir="r"',
  'cover up': 'cover dir="u"',
  'cover down': 'cover dir="d"',
  'vertical blinds': 'blinds dir="vert"',
  'vertical checkerboard': 'checker dir="vert"',
  'wheel one spoke': 'wheel spokes="1"',
  'wheel two spokes': 'wheel spokes="2"',
  'wheel eight spokes': 'wheel spokes="8"',
  push: 'push dir="l"',
  'push right': 'push dir="r"',
  'push up': 'push dir="u"',
  'push down': 'push dir="d"',
  'wipe left': 'wipe dir="l"',
  'wipe right': 'wipe dir="r"',
  'wipe up': 'wipe dir="u"',
  'wipe down': 'wipe dir="d"',
  'split vertical': 'split orient="vert" dir="out"',
  'split horizontal': 'split orient="horz" dir="out"',
  'box open': 'zoom dir="out"',
  iris: 'circle',
  'diagonal up left': 'cover dir="lu"',
  'diagonal up right': 'cover dir="ru"',
  'diagonal down left': 'cover dir="ld"',
  'diagonal down right': 'cover dir="rd"',
};
export const approximated = (name: Transition) => !Object.hasOwn(effects, name);
function transitionXml(s: Slide) {
  const xml = effects[s.transition] ?? 'fade';
  if (!xml && !s.advance && !s.noClick) return '';
  const ms = Math.round((s.duration ?? 0.4) * 1000);
  const time = s.advance ? ` advTm="${Math.round(s.advance * 1000)}"` : '';
  const speed = ms < 700 ? 'fast' : ms < 1500 ? 'med' : 'slow';
  const body = (duration: string) =>
    `<p:transition spd="${speed}" advClick="${s.noClick ? 0 : 1}"${time}${duration}>${xml ? '<p:' + xml + '/>' : ''}</p:transition>`;
  return (
    '<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main">' +
    '<mc:Choice Requires="p14">' +
    body(` p14:dur="${ms}"`) +
    '</mc:Choice><mc:Fallback>' +
    body('') +
    '</mc:Fallback></mc:AlternateContent>'
  );
}
import { applyCrops } from './crop';
export function writeShow(bytes: ArrayBuffer, slides: Slide[]): ArrayBuffer {
  // Only rewrite our own known generator output, never arbitrary user-supplied XML.
  const parts = unpack(bytes, 4000, 60_000_000);
  for (const [i, s] of slides.entries()) {
    const path = `ppt/slides/slide${i + 1}.xml`;
    const source = applyCrops(strFromU8(parts[path]), s);
    if (!source.includes('</p:clrMapOvr>') || !/<p:cSld(?: name="[^"]*")?>/.test(source))
      throw new Error('Cannot safely write slide timing. Save a native copy.');
    const name = escapeXml(s.name).replaceAll('\n', '&#10;').replaceAll('\r', '&#13;');
    parts[path] = strToU8(
      source
        .replace(/<p:cSld(?: name="[^"]*")?>/, () => `<p:cSld name="${name}">`)
        .replace(
          '</p:clrMapOvr>',
          () => '</p:clrMapOvr>' + transitionXml(s) + pptxTiming(s, source),
        ),
    );
  }
  return zipSync(parts, { level: 1 }).buffer as ArrayBuffer;
}
function readEffect(el: Element): Transition {
  const tag = el.localName;
  const dir = attribute(el, 'dir');
  if (tag === 'wheel') {
    const spokes = attribute(el, 'spokes');
    if (spokes === '1') return 'wheel one spoke';
    if (spokes === '2') return 'wheel two spokes';
    if (spokes === '8') return 'wheel eight spokes';
  }
  if (tag === 'blinds' && dir === 'vert') return 'vertical blinds';
  if (tag === 'checker' && dir === 'vert') return 'vertical checkerboard';
  if (tag === 'fade') return 'fade';
  if (tag === 'diamond' || tag === 'wheel' || tag === 'dissolve' || tag === 'blinds') return tag;
  if (tag === 'checker') return 'checkerboard';
  if (tag === 'cut') return 'appear';
  if (tag === 'newsflash') return 'news';
  if (tag === 'circle') return 'iris';
  if (tag === 'zoom' && dir === 'out') return 'box open';
  if (tag === 'randomBar')
    return dir === 'vert' ? 'random bars vertical' : 'random bars horizontal';
  if (tag === 'split' && dir !== 'out')
    return attribute(el, 'orient') === 'vert' ? 'split vertical inward' : 'split horizontal inward';
  if (tag === 'split' && dir === 'out')
    return attribute(el, 'orient') === 'vert' ? 'split vertical' : 'split horizontal';
  if (['wipe', 'push', 'cover', 'strips'].includes(tag)) {
    const entry = Object.entries(effects).find(
      ([, value]) => value === `${tag} dir="${dir || (tag === 'strips' ? 'lu' : 'l')}"`,
    );
    if (entry) return entry[0] as Transition;
  }
  return 'none';
}
export function readShow(doc: Document) {
  const sld = doc.documentElement;
  const name = descendants(doc, 'cSld')[0]?.getAttribute('name');
  const t = descendants(doc, 'transition')[0];
  const effect =
    t && Array.from(t.children).find((e) => !['sndAc', 'extLst'].includes(e.localName));
  const ms = t ? Number(attribute(t, 'dur')) : 0;
  const seconds = Number(t?.getAttribute('advTm')) / 1000;
  const speed = t?.getAttribute('spd');
  return {
    ...(name ? { name } : {}),
    hidden: ['0', 'false', 'off'].includes(sld.getAttribute('show') ?? ''),
    ...(t && ['0', 'false'].includes(t.getAttribute('advClick') ?? '') ? { noClick: true } : {}),
    transition: effect ? readEffect(effect) : ('none' as Transition),
    ...(effect
      ? {
          duration:
            ms >= 100 && ms <= 3000 ? ms / 1000 : speed === 'slow' ? 2 : speed === 'med' ? 1 : 0.4,
        }
      : {}),
    ...(seconds >= 1 && seconds <= 3600 ? { advance: seconds } : {}),
  };
}
