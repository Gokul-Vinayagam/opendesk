type State = {
  skip: boolean;
  uc: number;
  hidden: boolean;
  style: number;
  size: number;
  align: string;
};
const destinations = new Set(
  'fonttbl colortbl stylesheet info pict object header footer headerl headerr headerf footerl footerr footerf filetbl listtable listoverridetable fldinst datastore themedata annotation footnote shp shppict nonshppict xmlnstbl generator'.split(
    ' ',
  ),
);
const punctuation: Record<string, string> = {
  par: '\n',
  line: '\n',
  tab: '\t',
  emdash: '—',
  endash: '–',
  bullet: '•',
  lquote: '‘',
  rquote: '’',
  ldblquote: '“',
  rdblquote: '”',
  cell: '\t',
  row: '\n',
  page: '\f',
};
export const styles = ['bold', 'italic', 'underline', 'strike', 'superscript', 'subscript'];
export const codes = ['b', 'i', 'ul', 'strike', 'super', 'sub'];
export const aligns = ['left', 'right', 'center', 'justify'];
export const alignmentCodes = ['ql', 'qr', 'qc', 'qj'];
export function scanRtf(
  source: string,
  emit: (text: string, state: State, word?: string) => void,
  layout?: (word: string, n: number) => void,
) {
  if (!/^\{\\rtf[12]\b/.test(source)) throw new Error('This is not a supported RTF document.');
  const cp = /\\ansicpg(\d+)/.exec(source)?.[1];
  if (cp && cp !== '1252')
    throw new Error('This RTF code page is unsupported. Save a UTF-8 TXT or DOCX copy first.');
  const stack: State[] = [];
  let state: State = { skip: false, uc: 1, hidden: false, style: 0, size: 0, align: 'left' },
    fallback = 0;
  const decode = new TextDecoder('windows-1252');
  const control = /([a-z]+)(-?\d+)? ?/iy;
  const send = (text: string, word?: string) => {
    if (fallback) {
      const count = Math.min(text.length, fallback);
      fallback -= count;
      text = text.slice(count);
    }
    if (!state.skip && !state.hidden && text) emit(text, state, word);
  };
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '{' || c === '}') {
      fallback = 0;
      if (c === '{') {
        if (stack.length > 100) throw Error('RTF nesting exceeds the safe limit.');
        stack.push({ ...state });
      } else {
        const prev = stack.pop();
        if (!prev) throw Error('Malformed RTF groups.');
        state = prev;
        if (
          !stack.length &&
          source
            .slice(i + 1)
            .replace(/\0/g, '')
            .trim()
        )
          throw Error('Unexpected data after RTF document.');
        if (!stack.length) return;
      }
      continue;
    }
    if (c !== '\\') {
      if (c === '\n' || c === '\r') continue;
      const start = i;
      while (i + 1 < source.length && !/[{}\\\r\n]/.test(source[i + 1])) i++;
      if (!state.skip) send(source.slice(start, i + 1));
      continue;
    }
    const next = source[++i];
    if (next === '*') {
      state.skip = true;
      continue;
    }
    if (/[{}\\]/.test(next)) {
      send(next);
      continue;
    }
    if (next === "'") {
      const hex = source.slice(i + 1, i + 3);
      if (!/^[\da-f]{2}$/i.test(hex)) throw Error('Malformed RTF character escape.');
      i += 2;
      if (!state.skip) send(decode.decode(Uint8Array.of(parseInt(hex, 16))));
      continue;
    }
    control.lastIndex = i;
    const match = control.exec(source);
    if (!match) {
      if (next === '~') send('\u00a0');
      else if (next === '_') send('‑');
      continue;
    }
    i = control.lastIndex - 1;
    const word = match[1],
      n = Number(match[2]);
    if (destinations.has(word)) state.skip = true;
    if (word === 'bin') {
      if (!Number.isSafeInteger(n) || n < 0 || n > source.length - i - 1)
        throw Error('Invalid RTF binary data.');
      i += n;
      continue;
    }
    if (state.skip) continue;
    if (fallback) {
      fallback--;
      continue;
    }
    const bit = codes.indexOf(word),
      align = alignmentCodes.indexOf(word);
    if (word === 'trowd' && !state.hidden) emit('', state, word);
    else if (word === 'uc' && Number.isInteger(n)) state.uc = Math.max(0, Math.min(255, n));
    else if (word === 'u') {
      if (!Number.isInteger(n) || n < -32768 || n > 65535) throw Error('Invalid RTF Unicode.');
      send(String.fromCharCode(n));
      fallback = state.uc;
    } else if (word === 'v') state.hidden = n !== 0;
    else if (word === 'plain') {
      state.style = state.size = 0;
      state.hidden = false;
    } else if (word === 'pard') state.align = 'left';
    else if (align >= 0) state.align = aligns[align];
    else if (word === 'fs') state.size = n >= 12 && n <= 288 ? n / 2 : 0;
    else if (word === 'ulnone') state.style &= ~4;
    else if (word === 'nosupersub') state.style &= 15;
    else if (bit >= 0) {
      if (bit >= 4) state.style &= 15;
      if (n === 0) state.style &= ~(1 << bit);
      else state.style |= 1 << bit;
    } else if (Object.hasOwn(punctuation, word)) send(punctuation[word], word);
    else if (stack.length === 1) layout?.(word, n);
  }
  throw Error('This RTF is truncated.');
}
export function rtfText(source: string) {
  let out = '';
  scanRtf(source, (text) => {
    out += text;
  });
  return out;
}
export const rtfHeader = '{\\rtf1\\ansi\\ansicpg1252\\uc1 ';
export function escaped(text: string) {
  return text.replace(/[{}\\\n\t\r\u0080-\uffff]/g, (c) => {
    const code = c.charCodeAt(0);
    if (c === '\n') return '\\par\n';
    if (c === '\r') return '';
    if (c === '\t') return '\\tab ';
    return code > 127 ? '\\u' + (code > 32767 ? code - 65536 : code) + ' ?' : '\\' + c;
  });
}
export const toRtf = (text: string) => rtfHeader + escaped(text) + '}';
