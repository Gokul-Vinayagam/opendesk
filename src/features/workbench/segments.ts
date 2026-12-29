export function segments(text: string) {
  if (text.length > 200000) throw Error('Use up to 200,000 characters.');
  const parts: string[] = [];
  for (const line of text.split(/(\r\n|[\n\r\t]+)/)) {
    let start = 0;
    while (start < line.length) {
      let end = Math.min(start + 1800, line.length);
      if (end < line.length) {
        const value = line.slice(start, end);
        const split = Math.max(...['. ', '? ', '! ', '। ', '。'].map((s) => value.lastIndexOf(s)));
        const space = value.lastIndexOf(' ');
        if (split >= 900) end = start + split + 1;
        else if (space >= 900) end = start + space;
        else if (/[\uD800-\uDBFF]/.test(line[end - 1])) end--;
      }
      parts.push(line.slice(start, end));
      start = end;
    }
  }
  return parts;
}
export async function translateParts(
  text: string,
  signal: AbortSignal,
  run: (v: string) => Promise<string>,
  progress: (s: string) => void,
) {
  const list = segments(text),
    memo = new Map<string, string>();
  const output: string[] = [];
  let length = 0;
  for (const [index, part] of list.entries()) {
    signal.throwIfAborted();
    const core = part.trim();
    if (!core) {
      output.push(part);
      continue;
    }
    if (!memo.has(core)) {
      progress('Translating section ' + (index + 1) + ' of ' + list.length);
      const next = await run(core);
      signal.throwIfAborted();
      memo.set(core, next);
    }
    const value = part.replace(core, () => memo.get(core)!);
    length += value.length;
    if (length > 600000) throw Error('Translated result too large. Try a shorter source.');
    output.push(value);
  }
  return output.join('');
}
