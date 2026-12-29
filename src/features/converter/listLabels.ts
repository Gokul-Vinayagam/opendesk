import { numeral } from '../../lib/numbering';
import { children } from './xml';
// Resolve the local list style for each level. Materialize counters in editable text.
export function listLabels(paragraphs: Element[], styles: (Element | undefined)[] = []) {
  const counters: { style: string; n: number }[] = [];
  return paragraphs.map((p) => {
    const props = children(p, 'pPr')[0];
    const level = Math.min(8, Math.max(0, Math.floor(Number(props?.getAttribute('lvl')) || 0)));
    const list = p.parentElement && children(p.parentElement, 'lstStyle')[0];
    const inherited = [list, ...styles].flatMap((s) =>
      s ? [children(s, 'lvl' + (level + 1) + 'pPr')[0], children(s, 'defPPr')[0]] : [],
    );
    const mark = [props, ...inherited].flatMap((v) =>
      v
        ? Array.from(v.children).filter((c) =>
            ['buChar', 'buAutoNum', 'buNone'].includes(c.localName),
          )
        : [],
    )[0];
    const last = counters[level];
    counters.length = level;
    if (!mark || mark.localName === 'buNone') return '';
    const indent = '  '.repeat(level);
    if (mark.localName === 'buChar') return indent + (mark.getAttribute('char') || '•') + ' ';
    const style = mark.getAttribute('type') ?? 'arabicPeriod';
    const start = Number(mark.getAttribute('startAt'));
    const n =
      Number.isInteger(start) &&
      start >= 1 &&
      start <= 32767 &&
      (mark.parentElement === props || last?.style !== style)
        ? start
        : last?.style === style
          ? last.n + 1
          : 1;
    counters[level] = { style, n };
    const value = numeral(
      n,
      style.startsWith('romanUc')
        ? 'upperRoman'
        : style.startsWith('romanLc')
          ? 'lowerRoman'
          : style.startsWith('alphaUc')
            ? 'upperLetter'
            : style.startsWith('alphaLc')
              ? 'lowerLetter'
              : 'decimal',
    );
    return (
      indent +
      (style.endsWith('ParenBoth') ? '(' : '') +
      value +
      (/Paren(Both|R)$/.test(style) ? ')' : style.endsWith('Plain') ? '' : '.') +
      ' '
    );
  });
}
