import { numberStyle } from '../../lib/numbering';
import { defaultSetup, dimensions, type PageSetup } from './model';
import { attribute, children, descendants, xmlDocument } from '../converter/xml';
export function docxSetup(source: string): PageSetup | undefined {
  if (!source || source.length > 2_000_000) return;
  const sections = descendants(xmlDocument(source), 'sectPr');
  if (!sections.length || sections.length > 200) return;
  const setup = sectionSetup(sections[0]);
  if (sections.length > 1) {
    const geometry = (section: Element) => {
      const v = sectionSetup(section);
      const size = children(section, 'pgSz')[0];
      return JSON.stringify([
        size && attribute(size, 'w'),
        size && attribute(size, 'h'),
        v.size,
        v.landscape,
        { ...v.design, start: undefined },
      ]);
    };
    const signature = geometry(sections[0]);
    if (
      sections
        .slice(1)
        .some(
          (s) =>
            geometry(s) !== signature ||
            children(s, 'pgNumType').some((n) => attribute(n, 'start')),
        )
    )
      return;
  }
  return setup;
}
function sectionSetup(section: Element) {
  const size = children(section, 'pgSz')[0],
    margin = children(section, 'pgMar')[0];
  const setup: PageSetup = { ...defaultSetup, design: {} };
  if (size) {
    const w = (Number(attribute(size, 'w')) * 25.4) / 1440,
      h = (Number(attribute(size, 'h')) * 25.4) / 1440;
    const sizes: PageSetup['size'][] = ['A3', 'A4', 'A5', 'Letter', 'Legal', 'B5', 'Envelope DL'];
    for (const paper of sizes)
      for (const landscape of [false, true]) {
        const [x, y] = dimensions({ ...setup, size: paper, landscape });
        if (Math.abs(x - w) < 1 && Math.abs(y - h) < 1) {
          setup.landscape = landscape;
          setup.size = paper;
        }
      }
  }
  if (margin)
    for (const side of ['left', 'top', 'bottom', 'right'] as const) {
      const mm = Math.round((Number(attribute(margin, side)) * 25.4) / 144) / 10;
      if (mm >= 10 && mm <= 40) setup.design![side] = mm;
    }
  const columns = children(section, 'cols')[0],
    bidi = children(section, 'bidi')[0];
  if (columns && !children(columns, 'col').length) {
    const n = Number(attribute(columns, 'num'));
    if (n === 2 || n === 3) setup.design!.columns = n;
  }
  if (bidi && !['0', 'false', 'off'].includes(attribute(bidi, 'val') ?? ''))
    setup.design!.direction = 'rtl';
  if (children(section, 'lnNumType').length) setup.design!.lines = true;
  if (children(section, 'pgBorders').length) setup.design!.border = true;
  const start = children(section, 'pgNumType')[0];
  if (start) {
    if (attribute(start, 'fmt')) setup.design!.numbering = numberStyle(attribute(start, 'fmt'));
    const n = Number(attribute(start, 'start'));
    if (Number.isInteger(n) && n > 0 && n <= 9999) setup.design!.start = n;
  }
  return setup;
}
export function runningText(xml?: string) {
  if (!xml || xml.length > 100000) return '';
  const doc = xmlDocument(xml);
  if (
    ['fldChar', 'instrText', 'fldSimple', 'drawing', 'pict', 'del', 'sdt', 'tbl', 'ins'].some(
      (name) => descendants(doc, name).length,
    )
  )
    return '';
  return descendants(doc, 'p')
    .map((p) =>
      descendants(p, 't')
        .map((t) => t.textContent)
        .join(''),
    )
    .join(' · ')
    .trim()
    .slice(0, 250);
}
export function footerInfo(xml?: string) {
  const fallback = { text: runningText(xml), numbers: false };
  if (!xml || xml.length > 100000) return fallback;
  const doc = xmlDocument(xml);
  const fields = descendants(doc, 'fldSimple'),
    instructions = descendants(doc, 'instrText');
  const fieldName = (v: string | null) =>
    v
      ?.trim()
      .replace(/(?:\s+\\\*\s+(?:MERGEFORMAT|Arabic))+$/i, '')
      .toUpperCase();
  if (
    fields.length === 2 &&
    !instructions.length &&
    fieldName(attribute(fields[0], 'instr')) === 'PAGE' &&
    fieldName(attribute(fields[1], 'instr')) === 'NUMPAGES'
  ) {
    const p = fields[0].parentElement;
    if (p?.localName === 'p' && p === fields[1].parentElement && fields[1] === p.lastElementChild) {
      const nodes = Array.from(p.children).slice(Array.from(p.children).indexOf(fields[0]));
      if (
        nodes
          .slice(1, -1)
          .every(
            (n) =>
              n.localName === 'r' &&
              /^[\s/]*$|^\s*of\s*$/i.test(n.textContent ?? '') &&
              !descendants(n, 'drawing').length,
          )
      ) {
        nodes.forEach((n) => n.remove());
        return {
          text: runningText(new XMLSerializer().serializeToString(doc)),
          numbers: true,
          totalPages: true,
        };
      }
    }
  }
  if (
    !fields.length &&
    instructions.length === 2 &&
    fieldName(instructions[0].textContent) === 'PAGE' &&
    fieldName(instructions[1].textContent) === 'NUMPAGES'
  ) {
    const p = instructions[0].parentElement?.parentElement;
    if (p && p.localName === 'p' && instructions[1].parentElement?.parentElement === p) {
      const markers = descendants(p, 'fldChar');
      if (
        markers.map((n) => attribute(n, 'fldCharType')).join(',') ===
        'begin,separate,end,begin,separate,end'
      ) {
        const start = markers[0].parentElement!;
        const nodes = Array.from(p.children);
        const first = nodes.indexOf(start);
        if (first >= 0 && nodes.at(-1) === markers.at(-1)!.parentElement) {
          nodes.slice(first).forEach((n) => n.remove());
          return {
            text: runningText(new XMLSerializer().serializeToString(doc)),
            numbers: true,
            totalPages: true,
          };
        }
      }
    }
  }
  const isPage = (s: string) => /^\s*PAGE(?:\s+\\\*\s+(?:MERGEFORMAT|Arabic))?\s*$/i.test(s);
  if (fields.length === 1 && !instructions.length && isPage(attribute(fields[0], 'instr') ?? '')) {
    fields[0].remove();
  } else if (
    !fields.length &&
    instructions.length === 1 &&
    isPage(instructions[0].textContent ?? '')
  ) {
    const markers = descendants(doc, 'fldChar');
    if (
      ![2, 3].includes(markers.length) ||
      attribute(markers[0], 'fldCharType') !== 'begin' ||
      attribute(markers.at(-1)!, 'fldCharType') !== 'end'
    )
      return fallback;
    const start = markers[0].parentElement,
      end = markers.at(-1)!.parentElement;
    if (
      !start ||
      !end ||
      start.parentElement !== end.parentElement ||
      start.localName !== 'r' ||
      end.localName !== 'r'
    )
      return fallback;
    const siblings = Array.from(start.parentElement!.children);
    const a = siblings.indexOf(start),
      b = siblings.indexOf(end);
    if (a > b || !siblings.slice(a, b + 1).some((n) => n.contains(instructions[0])))
      return fallback;
    siblings.slice(a, b + 1).forEach((n) => n.remove());
  } else return fallback;
  return { text: runningText(new XMLSerializer().serializeToString(doc)), numbers: true };
}
