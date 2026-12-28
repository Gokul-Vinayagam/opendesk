import { defaultSetup, dimensions, type PageSetup } from './model';
import { attribute, children, descendants, xmlDocument } from '../converter/xml';
export function docxSetup(source: string): PageSetup | undefined {
  if (!source || source.length > 2_000_000) return;
  const sections = descendants(xmlDocument(source), 'sectPr');
  if (sections.length !== 1) return;
  const section = sections[0],
    size = children(section, 'pgSz')[0],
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
  const start = children(section, 'pgNumType')[0];
  if (start) {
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
