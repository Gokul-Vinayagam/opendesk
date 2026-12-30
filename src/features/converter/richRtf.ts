import { paperDesign } from '../writer/desk/layout';
import {
  defaultSetup,
  dimensions,
  plainText,
  type WriterNode,
  type WriterMark,
  type PageSetup,
} from '../writer/model';
import { scanRtf, styles, codes, aligns, alignmentCodes, escaped, rtfHeader } from './rtf';
const sides = ['left', 'right', 'top', 'bottom'] as const;
const twips = (mm: number) => Math.round((mm * 1440) / 25.4);
export function readRichRtf(source: string) {
  const content: WriterNode[] = [],
    layout = new Map<string, number>();
  let children: WriterNode[] = [],
    last = '',
    align = 'left',
    count = 0;
  function add(node: WriterNode, list = children) {
    if (++count > 50000) throw Error('Too many formatted RTF elements. Split the document first.');
    list.push(node);
  }
  function paragraph() {
    add({ type: 'paragraph', attrs: { textAlign: align }, content: children }, content);
    children = [];
    last = '';
  }
  scanRtf(
    source,
    (text, s, word) => {
      align = s.align;
      if (word === 'par' || word === 'row') {
        paragraph();
        return;
      }
      if (word === 'page') {
        if (children.length) paragraph();
        add({ type: 'pageBreak' }, content);
        return;
      }
      if (word === 'line') {
        add({ type: 'hardBreak' });
        last = '';
        return;
      }
      const signature = s.style + '-' + s.size;
      if (signature === last) {
        children[children.length - 1].text += text;
        return;
      }
      const marks: WriterMark[] = styles.flatMap((type, i) =>
        s.style & (1 << i) ? [{ type }] : [],
      );
      if (s.size) marks.push({ type: 'textStyle', attrs: { fontSize: s.size + 'pt' } });
      add({ type: 'text', text, marks });
      last = signature;
    },
    (word, n) => {
      if (/^(paper[wh]|marg[lrtb]|cols)$/.test(word) && Number.isInteger(n)) layout.set(word, n);
    },
  );
  if (children.length || !content.length) paragraph();
  const setup: PageSetup = { ...defaultSetup, numbers: false, design: {} };
  const sizes: PageSetup['size'][] = ['Letter', 'Legal', 'A3', 'A4', 'A5', 'B5', 'Envelope DL'];
  for (const size of sizes)
    for (const landscape of [false, true]) {
      const [w, h] = dimensions({ ...setup, size, landscape });
      if (
        Math.abs(twips(w) - Number(layout.get('paperw'))) < 56 &&
        Math.abs(twips(h) - Number(layout.get('paperh'))) < 56
      )
        Object.assign(setup, { size, landscape });
    }
  for (const side of sides) {
    const mm = Math.round((Number(layout.get('marg' + side[0])) * 254) / 1440) / 10;
    if (mm >= 10 && mm <= 40) setup.design![side] = mm;
  }
  const cols = layout.get('cols');
  if (cols === 2 || cols === 3) setup.design!.columns = cols;
  return {
    body: { type: 'doc', content },
    setup,
    warnings: [
      'RTF keeps basic text styles, alignment, page breaks and supported paper settings. Check layout and lists. Tables become text. Pictures, running headers, footers and embedded objects are omitted.',
    ],
  };
}
export function richRtf(body: WriterNode, setup: PageSetup = defaultSetup) {
  const [w, h] = dimensions(setup);
  const design = paperDesign(setup);
  let result =
    rtfHeader +
    '\\paperw' +
    twips(w) +
    '\\paperh' +
    twips(h) +
    (setup.landscape ? '\\landscape' : '');
  for (const side of sides) result += '\\marg' + side[0] + twips(design[side]);
  result += '\\cols' + design.columns + '\n';
  function write(n: WriterNode) {
    if (n.type === 'text') {
      let prefix = '';
      for (const mark of n.marks ?? []) {
        const i = styles.indexOf(mark.type);
        if (i >= 0) prefix += '\\' + codes[i];
        if (mark.type === 'textStyle') {
          const m = /^(\d+(?:\.\d+)?)(pt|px)$/.exec(String(mark.attrs?.fontSize));
          const size = m ? Math.round(Number(m[1]) * (m[2] === 'px' ? 1.5 : 2)) : 0;
          if (size >= 12 && size <= 288) prefix += '\\fs' + size;
        }
      }
      result += '{' + (prefix ? prefix + ' ' : '') + escaped(n.text ?? '') + '}';
    } else if (n.type === 'hardBreak') result += '\\line ';
    else if (['pageBreak', 'sectionBreak'].includes(n.type)) result += '\\page\n';
    else if (n.type === 'image' || n.type === 'note') result += escaped(plainText(n));
    else {
      const para = ['paragraph', 'heading', 'codeBlock'].includes(n.type);
      const align = alignmentCodes[aligns.indexOf(String(n.attrs?.textAlign))] ?? 'ql';
      if (para) result += '\\pard\\plain\\' + align + (n.type === 'heading' ? '\\b' : '') + ' ';
      n.content?.forEach(write);
      if (para) result += '\\par\n';
    }
  }
  write(body);
  return result + '}';
}
