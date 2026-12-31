import { getSetting, updateSetting, type FileInfo } from '../../lib/storage';
import { readable, extract } from '../workbench/source';

const key = 'collections-v1';
export type Group = { id: string; name: string; ids: string[] };
export type Edit =
  | { action: 'new'; name: string; ids: string[] }
  | { action: 'rename'; id: string; name: string }
  | { action: 'add' | 'remove'; id: string; ids: string[] }
  | { action: 'delete'; id: string };
function parse(value?: string): Group[] {
  const data: unknown = JSON.parse(value ?? '[]');
  if (
    !Array.isArray(data) ||
    !data.every(
      (g: Group) =>
        g &&
        typeof g.id === 'string' &&
        typeof g.name === 'string' &&
        Array.isArray(g.ids) &&
        g.ids.every((id) => typeof id === 'string'),
    )
  )
    throw Error('Cannot read the saved collections. No changes were made.');
  return data as Group[];
}
export async function groups() {
  return parse(await getSetting(key));
}
export async function revise(edit: Edit) {
  const updated = await updateSetting(key, (raw) => {
    const list = parse(raw);
    if ('name' in edit) {
      const name = edit.name.trim();
      if (!name || name.length > 64) throw Error('Enter a collection name up to 64 characters.');
      if (
        list.some(
          (g) =>
            g.name.toLowerCase() === name.toLowerCase() &&
            (edit.action === 'new' || g.id !== edit.id),
        )
      )
        throw Error('That collection name is in use.');
    }
    if (edit.action === 'new')
      list.unshift({
        name: edit.name.trim(),
        id: crypto.randomUUID(),
        ids: [...new Set(edit.ids)],
      });
    else {
      const group = list.find((g) => g.id === edit.id);
      if (!group) throw Error('This collection was removed. Refresh the list and try again.');
      if (edit.action === 'delete') list.splice(list.indexOf(group), 1);
      else if (edit.action === 'rename') group.name = edit.name.trim();
      else {
        const ids = new Set(group.ids);
        for (const id of edit.ids)
          if (edit.action === 'add') ids.add(id);
          else ids.delete(id);
        group.ids = [...ids];
      }
    }
    return JSON.stringify(list);
  });
  return parse(updated);
}
export function category(f: FileInfo) {
  if (f.type === 'application/x-opendesk-ocr+json') return 'OCR';
  if (/\.(txt|opendoc|docx?|md|html?|rtf|odt)$/i.test(f.name)) return 'Documents';
  if (/\.(opensheet|xlsx?|ods|csv|tsv)$/i.test(f.name)) return 'Spreadsheets';
  if (/\.(openslides|pptx?|odp)$/i.test(f.name)) return 'Presentations';
  if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') return 'PDFs';
  return f.type.startsWith('image/') ? 'Images' : 'Other';
}
export function excerpt(source: string, phrase: string) {
  const clean = source.replace(/\s+/gu, ' ').trim();
  const term = phrase.trim().replace(/\s+/gu, ' ');
  const index = clean.toLowerCase().indexOf(term.toLowerCase());
  if (!term || index < 0) return;
  const start = Math.max(0, index - 58),
    end = index + term.length + 95;
  return {
    before: (start ? '…' : '') + clean.slice(start, index),
    hit: clean.slice(index, index + term.length),
    after: clean.slice(index + term.length, end) + (end < clean.length ? '…' : ''),
  };
}
export type Hit = NonNullable<ReturnType<typeof excerpt>>;
export async function scan(
  files: FileInfo[],
  phrase: string,
  signal: AbortSignal,
  report: (i: number, missed: number, hits: Map<string, Hit>) => void,
  cache?: { texts: Map<FileInfo, string>; size: number },
) {
  const hits = new Map<string, Hit>();
  let missed = 0;
  for (const [i, file] of files.entries()) {
    signal.throwIfAborted();
    if (!readable(file) || file.size > 30000000) missed++;
    else
      try {
        let text = cache?.texts.get(file);
        if (text === undefined) {
          text = await extract(file.id, signal);
          signal.throwIfAborted();
          if (cache && cache.size + text.length <= 1_000_000) {
            cache.texts.set(file, text);
            cache.size += text.length;
          }
        }
        const hit = excerpt(text, phrase);
        if (hit) hits.set(file.id, hit);
      } catch {
        signal.throwIfAborted();
        missed++;
      }
    signal.throwIfAborted();
    if (i % 8 === 0 || i === files.length - 1) report(i + 1, missed, new Map(hits));
  }
}

export interface Change {
  kind: 'add' | 'remove' | 'same';
  text: string;
}
export function compare(left: string, right: string, ignoreSpace: boolean): Change[] {
  const [a, b] = [left, right].map((s) => s.replace(/\r\n?/g, '\n').split('\n'));
  if (a.length > 1500 || b.length > 1500)
    throw Error('Compare up to 1,500 lines per source. Try shorter selections.');
  const normal = (s: string) => (ignoreSpace ? s.trim().replace(/\s+/g, ' ') : s);
  const first = a.map(normal),
    second = b.map(normal);
  const table = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      table[i][j] =
        first[i] === second[j]
          ? 1 + table[i + 1][j + 1]
          : Math.max(table[i + 1][j], table[i][j + 1]);
  const out: Change[] = [];
  let i = 0,
    j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && first[i] === second[j]) {
      out.push({ kind: 'same', text: a[i++] });
      j++;
    } else if (j >= b.length || (i < a.length && table[i + 1][j] >= table[i][j + 1]))
      out.push({ kind: 'remove', text: a[i++] });
    else out.push({ kind: 'add', text: b[j++] });
  }
  return out;
}
