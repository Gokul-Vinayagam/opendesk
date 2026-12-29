import { listLabels } from './listLabels';
import { textSources } from './pptxGeometry';
import { children, descendants } from './xml';

type NodeRef = Element | undefined;
const child = (el: NodeRef, tag: string) => el && children(el, tag)[0];
const field = (nodes: NodeRef[], key: string) =>
  nodes.find((n) => n?.hasAttribute(key))?.getAttribute(key);
const rgb = (node: NodeRef) => {
  const hex = node?.getAttribute('val') || node?.getAttribute('lastClr');
  return hex && /^[0-9a-f]{6}$/i.test(hex) ? '#' + hex : undefined;
};

export function slideColors(doc: Document, layout?: Document, master?: Document, theme?: Document) {
  const palette = theme && descendants(theme, 'clrScheme')[0];
  const map =
    descendants(doc, 'overrideClrMapping')[0] ??
    (layout && descendants(layout, 'overrideClrMapping')[0]) ??
    (master && descendants(master, 'clrMap')[0]);
  const defaults: Record<string, string> = { tx1: 'dk1', tx2: 'dk2', bg1: 'lt1', bg2: 'lt2' };
  const lookup = (name: string) => {
    const key = map?.getAttribute(name) ?? defaults[name] ?? name;
    const entry = child(palette, key);
    return (
      rgb(child(entry, 'srgbClr')) ??
      rgb(child(entry, 'sysClr')) ??
      (key === 'dk1' ? '#000000' : key === 'lt1' ? '#ffffff' : undefined)
    );
  };
  return (node: NodeRef) => {
    const fill = child(node, 'solidFill');
    const scheme = child(fill, 'schemeClr')?.getAttribute('val');
    return rgb(child(fill, 'srgbClr')) ?? (scheme ? lookup(scheme) : undefined);
  };
}

export function pptxText(
  shape: Element,
  pres: Document,
  layout: Document | undefined,
  master: Document | undefined,
  color: ReturnType<typeof slideColors>,
  theme?: Document,
) {
  const { parent, base, type, style } = textSources(shape, layout, master);
  const bodies = [shape, parent, base].map((s) => child(s, 'txBody'));
  const p = child(bodies[0], 'p');
  const own = child(p, 'pPr');
  const level = 'lvl' + (Number(own?.getAttribute('lvl') || 0) + 1) + 'pPr';
  const levels = (list: NodeRef) => [child(list, level), child(list, 'defPPr')];
  const title = style === 'title',
    sub = type === 'subTitle';
  const paragraphs = [
    own,
    ...bodies.flatMap((b) => levels(child(b, 'lstStyle'))),
    ...levels(
      child(
        master && descendants(master, 'txStyles')[0],
        (title ? 'title' : style === 'body' ? 'body' : 'other') + 'Style',
      ),
    ),
    ...levels(descendants(pres, 'defaultTextStyle')[0]),
  ];
  const runs = [
    child(child(p, 'r'), 'rPr'),
    ...paragraphs.map((el) => child(el, 'defRPr')),
    child(p, 'endParaRPr'),
  ];
  const faceName =
    field(
      runs.map((el) => child(el, 'latin')),
      'typeface',
    ) || (title ? '+mj-lt' : '+mn-lt');
  const face = faceName.startsWith('+')
    ? child(
        theme && descendants(theme, faceName.startsWith('+mj') ? 'majorFont' : 'minorFont')[0],
        'latin',
      )?.getAttribute('typeface')
    : faceName;
  const size =
    Number(field(runs, 'sz')) || (type === 'ctrTitle' ? 4400 : title ? 3600 : sub ? 2400 : 1800);
  const align = field(paragraphs, 'algn') ?? (sub || type === 'ctrTitle' ? 'ctr' : 'l');
  const anchor =
    field(
      bodies.map((b) => child(b, 'bodyPr')),
      'anchor',
    ) ?? (type === 'ctrTitle' ? 'b' : title ? 'ctr' : 't');
  const enabled = (key: string) => ['1', 'true'].includes(field(runs, key) ?? '');
  return {
    ...(face && /^[-\p{L}\p{N} ._]{1,80}$/u.test(face) ? { face } : {}),
    fontSize: Math.max(8, Math.min(144, size / 75)),
    color: runs.map(color).find(Boolean) ?? '#000000',
    bold: enabled('b'),
    italic: enabled('i'),
    ...(Number(
      field(
        paragraphs.map((a) => child(child(a, 'lnSpc'), 'spcPct')),
        'val',
      ),
    )
      ? {
          leading: Math.max(
            0.8,
            Math.min(
              3,
              Number(
                field(
                  paragraphs.map((a) => child(child(a, 'lnSpc'), 'spcPct')),
                  'val',
                ),
              ) / 100000,
            ),
          ),
        }
      : {}),
    underline: !['none', ''].includes(field(runs, 'u') ?? ''),
    strike: ['sngStrike', 'dblStrike'].includes(field(runs, 'strike') ?? ''),
    tracking: Math.min(16, Math.max(-2, (Number(field(runs, 'spc')) || 0) / 75)),
    align: align === 'ctr' ? 'center' : align === 'r' ? 'right' : 'left',
    vertical: anchor === 'ctr' ? 'middle' : anchor === 'b' ? 'bottom' : 'top',
  };
}

export function inheritedLabels(
  shape: Element,
  paragraphs: Element[],
  layout?: Document,
  master?: Document,
) {
  const { parent, base, style } = textSources(shape, layout, master);
  return listLabels(paragraphs, [
    child(child(parent, 'txBody'), 'lstStyle'),
    child(child(base, 'txBody'), 'lstStyle'),
    child(master && descendants(master, 'txStyles')[0], style + 'Style'),
  ]);
}
