// A literal closes at the matching parenthesis. Escaped delimiters never affect depth.
export function pdfLiteral(source: string, start: number) {
  let depth = 1;
  const bytes: number[] = [];
  for (let i = start + 1; i < source.length && bytes.length <= 32767; i++) {
    const ch = source[i];
    if (ch === '(' && ++depth > 100) return;
    if (ch === ')' && --depth === 0) return { end: i + 1, bytes };
    if (ch === '\\') {
      const next = source[++i];
      if (!next) return;
      if (next === '\r' || next === '\n') {
        if (next === '\r' && source[i + 1] === '\n') i++;
        continue;
      }
      if (/[0-7]/.test(next)) {
        let octal = next;
        while (octal.length < 3 && /[0-7]/.test(source[i + 1])) octal += source[++i];
        bytes.push(parseInt(octal, 8) & 255);
      } else if (/[()\\]/.test(next)) bytes.push(next.charCodeAt(0));
      else return;
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && source[i + 1] === '\n') i++;
      bytes.push(10);
    } else bytes.push(ch.charCodeAt(0));
  }
}
