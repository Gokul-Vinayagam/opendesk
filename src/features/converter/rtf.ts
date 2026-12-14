export function rtfText(source: string): string {
  if (!/^\{\\rtf[12]/.test(source)) throw new Error('This is not a supported RTF document.');
  const cp = /\\ansicpg(\d+)/.exec(source)?.[1];
  if (cp && cp !== '1252')
    throw new Error('This RTF code page is unsupported. Save a UTF-8 TXT or DOCX copy first.');
  const stack: { skip: boolean; uc: number }[] = [];
  let state = { skip: false, uc: 1 },
    out = '',
    fallback = 0;
  const destinations = new Set([
    'fonttbl',
    'colortbl',
    'stylesheet',
    'info',
    'pict',
    'object',
    'header',
    'footer',
    'headerl',
    'headerr',
    'footerl',
    'footerr',
    'filetbl',
    'listtable',
    'listoverridetable',
    'fldinst',
    'datastore',
    'themedata',
  ]);
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '{') {
      if (stack.length > 100) throw new Error('RTF nesting exceeds the safe limit.');
      stack.push({ ...state });
      continue;
    }
    if (c === '}') {
      const next = stack.pop();
      if (!next) throw new Error('Malformed RTF groups.');
      state = next;
      continue;
    }
    if (c !== '\\') {
      if (fallback) {
        fallback--;
        continue;
      }
      if (!state.skip && c !== '\r' && c !== '\n') out += c;
      continue;
    }
    const next = source[++i];
    if (next === '*') {
      state.skip = true;
      continue;
    }
    if (/[{}\\]/.test(next)) {
      if (fallback) fallback--;
      else if (!state.skip) out += next;
      continue;
    }
    if (next === "'") {
      const hex = source.slice(i + 1, i + 3);
      if (!/^[a-f0-9]{2}$/i.test(hex)) throw new Error('Malformed RTF character escape.');
      i += 2;
      if (fallback) fallback--;
      else if (!state.skip)
        out += new TextDecoder('windows-1252').decode(new Uint8Array([parseInt(hex, 16)]));
      continue;
    }
    const match = /^([a-z]+)(-?\d+)? ?/i.exec(source.slice(i));
    if (!match) {
      if (!state.skip && next === '~') out += ' ';
      continue;
    }
    i += match[0].length - 1;
    const word = match[1],
      n = Number(match[2]);
    if (destinations.has(word)) state.skip = true;
    if (word === 'bin') {
      if (!Number.isSafeInteger(n) || n < 0 || n > source.length - i)
        throw new Error('Invalid RTF binary data.');
      i += n;
      continue;
    }
    if (word === 'uc') {
      state.uc = Math.max(0, Math.min(8, n));
      continue;
    }
    if (state.skip) continue;
    if (word === 'u') {
      out += String.fromCharCode(n < 0 ? n + 65536 : n);
      fallback = state.uc;
    } else if (['par', 'line'].includes(word)) out += '\n';
    else if (word === 'tab') out += '\t';
    else if (word === 'emdash') out += '—';
    else if (word === 'endash') out += '–';
    else if (word === 'bullet') out += '•';
  }
  if (stack.length) throw new Error('This RTF is truncated.');
  return out;
}
export function toRtf(text: string) {
  let out = '{\\rtf1\\ansi\\ansicpg1252\\uc1 ';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i),
      c = text[i];
    out +=
      c === '\n'
        ? '\\par\n'
        : c === '\t'
          ? '\\tab '
          : /[{}\\]/.test(c)
            ? '\\' + c
            : code > 127
              ? '\\u' + (code > 32767 ? code - 65536 : code) + '?'
              : c;
  }
  return out + '}';
}
