import type { Sheet, Style } from '../model';
import { escapeXml } from '../../converter/xml';
import { fonts } from './properties';
export function alignment(a: Style) {
  const turn = a.rotation ?? 0;
  return (
    ' vertical="' +
    (a.vertical ?? 'center') +
    '" indent="' +
    (a.indent ?? 0) +
    '" textRotation="' +
    (turn < 0 ? 90 - turn : turn) +
    '"'
  );
}
export function extraFormat(xml: string) {
  const list = xml.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/)?.[1] ?? '';
  return [...list.matchAll(/<xf\b[^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g)].map(([xf]) => {
    const turn = Number(xf.match(/textRotation="(\d+)"/)?.[1] ?? 0);
    const indent = Number(xf.match(/indent="(\d+)"/)?.[1] ?? 0);
    const vertical = xf.match(/vertical="(top|center|bottom)"/)?.[1] as Style['vertical'];
    return {
      unlocked: /locked="(0|false)"/.test(xf),
      style: {
        vertical,
        indent: Math.min(15, indent),
        rotation: turn > 180 ? 0 : turn > 90 ? 90 - turn : turn,
      },
    };
  });
}
export function fontName(n?: string) {
  return n && fonts.includes(n) ? n : undefined;
}
const paperIds = { A4: 9, A3: 8, Letter: 1, Legal: 5 };
export function layoutXml(s: Sheet) {
  const p = s.paper;
  if (!p) return s.landscape ? '<pageSetup orientation="landscape"/>' : '';
  const m = ((p.margin ?? 15) / 25.4).toFixed(4);
  const text = (v = '') => '&amp;C' + escapeXml(v.replaceAll('&', '&&'));
  const cuts = p.breaks ?? [];
  return (
    '<printOptions headings="' +
    Number(!!p.headings) +
    '" gridLines="' +
    Number(p.grid !== false) +
    '"/>' +
    '<pageMargins left="' +
    m +
    '" right="' +
    m +
    '" top="' +
    m +
    '" bottom="' +
    m +
    '" header="0.25" footer="0.25"/>' +
    '<pageSetup paperSize="' +
    paperIds[p.size ?? 'A4'] +
    '" scale="' +
    (p.scale ?? 100) +
    '" orientation="' +
    (s.landscape ? 'landscape' : 'portrait') +
    '"/>' +
    '<headerFooter><oddHeader>' +
    text(p.header) +
    '</oddHeader><oddFooter>' +
    text(p.footer) +
    '</oddFooter></headerFooter>' +
    (cuts.length
      ? '<rowBreaks count="' +
        cuts.length +
        '" manualBreakCount="' +
        cuts.length +
        '">' +
        cuts.map((n) => '<brk id="' + n + '" min="0" max="16383" man="1"/>').join('') +
        '</rowBreaks>'
      : '')
  );
}
export function importLayout(xml: string, s: Sheet) {
  s.protected = /<sheetProtection\b[^>]*sheet="(1|true)"/.test(xml);
  const setup = xml.match(/<pageSetup\b[^>]*>/)?.[0];
  if (!setup) return;
  const size = Object.entries(paperIds).find(([, id]) =>
    setup.includes('paperSize="' + id + '"'),
  )?.[0] as keyof typeof paperIds | undefined;
  const scale = Number(setup.match(/scale="(\d+)"/)?.[1]);
  const margin = Math.round(Number(xml.match(/<pageMargins\b[^>]*left="([\d.]+)"/)?.[1]) * 25.4);
  const opt = xml.match(/<printOptions\b[^>]*>/)?.[0] ?? '';
  const read = (key: string) =>
    xml
      .match(new RegExp('<odd' + key + '>&amp;C([^<]*)</odd' + key + '>'))?.[1]
      .replaceAll('&lt;', '<')
      .replaceAll('&gt;', '>')
      .replaceAll('&apos;', "'")
      .replaceAll('&quot;', '"')
      .replaceAll('&amp;', '&')
      .replaceAll('&&', '&')
      .slice(0, 200);
  s.paper = {
    ...s.paper,
    size,
    margin: [10, 15, 20, 25, 30].includes(margin) ? margin : undefined,
    scale: [50, 75, 90, 100, 110, 125, 150, 200].includes(scale) ? scale : undefined,
    headings: opt.includes('headings="1"'),
    grid: !opt.includes('gridLines="0"'),
    header: read('Header'),
    footer: read('Footer'),
    breaks: [
      ...(xml.match(/<rowBreaks\b[^>]*>([\s\S]*?)<\/rowBreaks>/)?.[1] ?? '').matchAll(
        /<brk\b[^>]*id="(\d+)"/g,
      ),
    ]
      .map((m) => Number(m[1]))
      .filter((n) => n > 0 && n <= 50000),
  };
}
