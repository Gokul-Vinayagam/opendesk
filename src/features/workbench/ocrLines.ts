export function joinSplit(lines: string[]) {
  return lines
    .join('\n')
    .replace(/(\p{L})[-\u00ad]\n[ \t]*(?=\p{Ll})/gu, '$1')
    .split('\n');
}

export function removeExtraSpaces(line: string) {
  return line.replace(/(?<! ) {2,}([,.;:!?])/g, '$1');
}
