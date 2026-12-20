import { buildCues } from './animation';
import type { Slide } from './model';

// Flatten relative starts into absolute delays from the click that owns each build.
function groups(s: Slide, ids: string[]) {
  const steps = new Map<number, { id: string; start: number; duration: number }[]>();
  const cues = buildCues(s);
  if (!cues.size) return [];
  if (ids.length !== s.items.length || new Set(ids).size !== ids.length)
    throw new Error('Cannot match each animation to a unique shape. Use a native project.');
  const shapes = new Map(s.items.map((o, i) => [o.id, ids[i]]));
  for (const [key, cue] of cues) {
    const items = steps.get(cue.step) ?? [];
    items.push({ id: shapes.get(key)!, start: cue.start, duration: cue.end - cue.start });
    steps.set(cue.step, items);
  }
  return [...steps].sort(([a], [b]) => a - b);
}
const ms = (seconds: number) => Math.round(seconds * 1000);
export function pptxTiming(s: Slide, source: string) {
  if (!s.items.some((o) => o.animation)) return '';
  const ids = Array.from(source.matchAll(/<p:cNvPr\s+id="(\d+)"/g), (m) => m[1]).slice(1);
  let node = 2;
  const condition = (delay: string | number) =>
    `<p:stCondLst><p:cond delay="${delay}"/></p:stCondLst>`;
  const par = (delay: string | number, body: string, attrs = '') =>
    `<p:par><p:cTn id="${++node}" fill="hold"${attrs}>${condition(delay)}<p:childTnLst>${body}</p:childTnLst></p:cTn></p:par>`;
  const timing = groups(s, ids)
    .map(([step, objects]) => {
      const effects = objects
        .map(({ id, start, duration }, index) => {
          const target = `<p:tgtEl><p:spTgt spid="${id}"/></p:tgtEl>`;
          const show = `<p:set><p:cBhvr><p:cTn id="${++node}" dur="1" fill="hold">${condition(0)}</p:cTn>${target}<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>`;
          const fade = `<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="${++node}" dur="${ms(duration)}"/>${target}</p:cBhvr></p:animEffect>`;
          const type = step && index === 0 ? 'clickEffect' : 'withEffect';
          return par(
            ms(start),
            show + fade,
            ` presetID="10" presetClass="entr" nodeType="${type}"`,
          );
        })
        .join('');
      return par(step ? 'indefinite' : 0, par(0, effects));
    })
    .join('');
  const navigation = ['prev', 'next']
    .map(
      (k) =>
        `<p:${k}CondLst><p:cond evt="${k === 'prev' ? 'onPrev' : 'onNext'}"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:${k}CondLst>`,
    )
    .join('');
  return `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${timing}</p:childTnLst></p:cTn>${navigation}</p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>`;
}
export function odpTiming(s: Slide, first: number) {
  const timing = groups(
    s,
    s.items.map((_, i) => 'shape' + (first + i)),
  )
    .map(([step, objects]) => {
      const body = objects
        .map(
          ({ id, start, duration }, i) =>
            `<anim:par smil:begin="${ms(start) / 1000}s" smil:fill="hold" presentation:node-type="${step && i === 0 ? 'on-click' : 'with-previous'}" presentation:preset-id="ooo-entrance-fade-in" presentation:preset-class="entrance"><anim:set smil:begin="0s" smil:dur="0.001s" smil:fill="hold" smil:targetElement="${id}" smil:attributeName="visibility" smil:to="visible"/><anim:transitionFilter smil:dur="${ms(duration) / 1000}s" smil:targetElement="${id}" smil:type="fade" smil:subtype="crossfade"/></anim:par>`,
        )
        .join('');
      return `<anim:par smil:begin="${step ? 'next' : '0s'}"><anim:par smil:begin="0s">${body}</anim:par></anim:par>`;
    })
    .join('');
  return timing
    ? `<anim:par presentation:node-type="timing-root"><anim:seq presentation:node-type="main-sequence">${timing}</anim:seq></anim:par>`
    : '';
}
