import { CFB } from 'xlsx';
import { deck, item, slide, readDeck } from '../model';
// Resolve only records in the current document. Fast-saved files also contain deleted slides.
type Compound = {
  read(data: Uint8Array, opts: { type: 'array' }): unknown;
  find(f: unknown, path: string): { content: Uint8Array } | null;
};
const cfb: Compound = CFB;
export function recoverPpt(data: Uint8Array, name: string) {
  if (
    data.length > 30_000_000 ||
    ![208, 207, 17, 224, 161, 177, 26, 225].every((v, i) => v === data[i])
  )
    throw Error('Expected a PowerPoint 97–2003 compound file.');
  const file = cfb.read(data, { type: 'array' });
  const stream = (path: string) => {
    const bytes = cfb.find(file, '/' + path)?.content;
    if (!bytes) throw Error('Missing ' + path);
    return new DataView(Uint8Array.from(bytes).buffer);
  };
  const user = stream('Current User'),
    doc = stream('PowerPoint Document');
  if (user.getUint32(12, true) !== 0xe391c05f)
    throw Error('Encrypted or unsupported legacy presentation. Save an unencrypted PPTX first.');
  const u = (i: number) => doc.getUint32(i, true);
  let budget = 150000;
  function record(i: number, limit = doc.byteLength) {
    const tag = doc.getUint16(i + 2, true),
      flags = doc.getUint16(i, true),
      start = i + 8,
      end = start + u(i + 4);
    if (--budget < 0 || end > limit) throw Error('Invalid PowerPoint record.');
    return { start, end, tag, instance: flags >>> 4, container: (flags & 15) === 15 };
  }
  type Rec = ReturnType<typeof record>;
  function* children(r: Rec) {
    for (let i = r.start; i < r.end;) {
      const child = record(i, r.end);
      yield child;
      i = child.end;
    }
  }
  let offset = user.getUint32(16, true),
    root = 0;
  const map = new Map<number, number>(),
    seen = new Set<number>();
  while (offset) {
    if (seen.has(offset) || seen.size > 1024) throw Error('Invalid edit chain.');
    seen.add(offset);
    const edit = record(offset);
    if (edit.tag !== 4085 || edit.end - edit.start < 28) throw Error('Invalid edit record.');
    root ||= u(edit.start + 16);
    const dir = record(u(edit.start + 12));
    if (![6001, 6002].includes(dir.tag)) throw Error('Invalid directory.');
    for (let j = dir.start; j < dir.end;) {
      const flag = u(j);
      j += 4;
      const count = flag >>> 20;
      if (j + count * 4 > dir.end || !count) throw Error('Invalid directory entry.');
      for (let k = 0; k < count; k++, j += 4) {
        const id = (flag & 0xfffff) + k;
        if (!map.has(id)) map.set(id, u(j));
        if (--budget < 0) throw Error('Presentation directory is too large.');
      }
    }
    offset = u(edit.start + 8);
  }
  function lookup(id: number, tag: number) {
    const pos = map.get(id);
    if (pos !== undefined) {
      const r = record(pos);
      if (r.tag === tag) return r;
    }
    throw Error('Missing slide reference.');
  }
  const document = lookup(root, 1000);
  const list = [...children(document)].find((r) => r.tag === 4080 && !r.instance);
  if (!list) throw Error('No slide records.');
  let remaining = 2_000_000;
  const read = (r: Rec) => {
    const bytes = new Uint8Array(doc.buffer, r.start, r.end - r.start);
    remaining -= bytes.length;
    if (remaining < 0) throw Error('Too much text.');
    const decoder = new TextDecoder('utf-16le', { fatal: true });
    // TextBytesAtom stores the low byte of each Unicode code point.
    const str = decoder.decode(r.tag === 4008 ? Uint16Array.from(bytes) : bytes);
    return str
      .replace(/[\r\v]/g, '\n')
      .replaceAll('\0', '')
      .trim();
  };
  const pages: { id: number; lines: string[] }[] = [];
  for (const r of children(list)) {
    if (r.tag === 1011) {
      if (pages.length >= 100 || r.end - r.start < 4) throw Error('Invalid slide list.');
      pages.push({ id: u(r.start), lines: [] });
    }
    if (r.tag === 4000 || r.tag === 4008) pages.at(-1)?.lines.push(read(r));
  }
  function drawing(r: Rec, lines: string[], depth = 0) {
    if (depth > 24) throw Error('Nested drawing limit.');
    for (const n of children(r)) {
      if (n.tag === 4000 || n.tag === 4008) lines.push(read(n));
      else if (n.container || n.tag === 1036 || n.tag === 0xf00d) drawing(n, lines, depth + 1);
    }
  }
  const result = deck(name.replace(/\.ppt$/i, '') + ' · recovered');
  let hasText = false;
  result.slides = pages.map(({ id, lines }, idx) => {
    drawing(lookup(id, 1006), lines);
    const parts = lines.filter(Boolean);
    if (parts.length) hasText = true;
    const s = slide();
    s.name = 'Slide ' + (idx + 1);
    s.items = parts.length
      ? [{ ...item(), text: parts[0], bold: true, width: 1120, fontSize: 42, y: 52 }]
      : [];
    if (parts.length > 1)
      s.items.push({
        ...item(),
        text: parts.slice(1).join('\n'),
        width: 1120,
        height: 495,
        y: 180,
        fontSize: 26,
      });
    return s;
  });
  if (!hasText) throw Error('No editable text could be recovered. Convert to PPTX for graphics.');
  return readDeck(JSON.stringify(result));
}
