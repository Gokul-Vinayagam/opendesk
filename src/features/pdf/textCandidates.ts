import { PDFName, PDFDict } from 'pdf-lib';
import { selectOccurrence, type Selection } from './selectOccurrence';
import { textOperator, type Adjustment } from './textOperator';
import { identityFont } from './identityFont';
import type { Replacement } from './studioTypes';
const name = PDFName.of;
function refuse(): never {
  throw Error('Unsupported replacement');
}
export const simpleText = (s: string) =>
  /^[\x20-\x7e\xa1-\xff\u0100-\u017f\u0370-\u052f\u3041-\u3096\u30a1-\u30fa\u4e00-\u9fff€–—‘’“”•…]+$/.test(
    s,
  );
export function textCandidates(
  source: string[],
  res: PDFDict,
  change: Extract<Replacement, { kind: 'text' }>,
  selection: Selection,
) {
  const { find, text } = change;
  const fonts = res.lookupMaybe(name('Font'), PDFDict);
  const readers = new Map<PDFDict, ReturnType<typeof identityFont>>();
  const candidates: {
    index: number;
    line: number;
    font: PDFDict;
    composite?: ReturnType<ReturnType<typeof identityFont>>['face'];
    offsets: Adjustment[];
    before: string;
    after: string;
    at?: number;
  }[] = [];
  source.forEach((stream, index) => {
    let inside = false,
      fontKey = '';
    const lines = stream.split(/\r?\n/);
    for (const [line, raw] of lines.entries()) {
      const op = raw.trim();
      if (op.endsWith(' BDC')) continue; // contentLines admits only a balanced MCID tag.
      if (op === 'BT') {
        if (inside) refuse();
        inside = true;
        fontKey = '';
        continue;
      }
      if (op === 'ET') {
        if (!inside) refuse();
        inside = false;
        continue;
      }
      const font = op.match(/^\/([\w-]+)\s+[\d.]+\s+Tf$/);
      if (inside && font) {
        fontKey = font[1];
        continue;
      }
      if (inside && /(?:^| )(?:q|Q|gs)$/.test(op)) refuse();
      const offsets: Adjustment[] = [];
      const dict =
        inside && fontKey && fonts && /(?:Tj|TJ|')$/.test(op)
          ? fonts.lookupMaybe(name(fontKey), PDFDict)
          : undefined;
      let composite: ReturnType<ReturnType<typeof identityFont>>['face'] | undefined;
      const decode =
        dict?.get(name('Subtype')) === name('Type0')
          ? (bytes: number[]) => {
              const read = readers.get(dict) ?? identityFont(dict);
              readers.set(dict, read);
              const run = read(bytes);
              composite = run.face;
              return run.text;
            }
          : undefined;
      const string = inside ? textOperator(op, offsets, decode) : undefined;
      if (string !== undefined) {
        if (change.partial ? !string.includes(find) : string !== find) continue;
        if (
          !simpleText(string) ||
          string.length > 32767 ||
          text.length > 32767 ||
          candidates.length >= 1000
        )
          refuse();
        const hit = selectOccurrence(string, change, selection);
        if (!hit) continue;
        if (!dict || (composite && hit.after.length > 16383)) refuse();
        candidates.push({
          index,
          line,
          font: dict,
          composite,
          offsets,
          before: string,
          ...hit,
        });
        continue;
      }
      if (/[()<>]|\b(?:BT|ET|Tf|Tj|TJ)\b/.test(op)) refuse();
    }
    if (inside) refuse();
  });
  return candidates;
}
