import { mergeLine, fillFields } from '../writer/desk/merge';
export function templateValues(source: string) {
  const map = new Map<string, string>();
  for (const row of source.split(/\r?\n/)) {
    if (!row.trim()) continue;
    const i = row.indexOf('='),
      key = row.slice(0, i).trim(),
      value = row.slice(i + 1).trim();
    if (
      i < 1 ||
      !key ||
      key.length > 80 ||
      /[{}]/.test(key) ||
      map.has(key) ||
      value.length > 500 ||
      map.size >= 100
    )
      throw Error('Use up to 100 distinct field names, one Name=Value per line.');
    map.set(key, value);
  }
  return map;
}
import { getFile, type StoredFile } from '../../lib/storage';
export async function fromLocalTemplate(id: string, name: string, clean = false, fields = '') {
  return copyProject(await getFile(id), name, clean, fields);
}
export async function copyProject(
  f: StoredFile | undefined,
  name: string,
  clean = false,
  fields = '',
) {
  if (!f || !name.trim() || name.length > 80 || /[\\/]/.test(name))
    throw Error('Choose a local template and a name up to 80 characters without slashes.');
  const data = templateValues(fields);
  const raw = await f.blob.text(),
    newId = crypto.randomUUID();
  if (data.size && (raw.match(/\{\{/g)?.length ?? 0) > 10000)
    throw Error('Use a template with fewer fields.');
  if (/\.opendoc$/i.test(f.name)) {
    const { readWriter, saveWriter } = await import('../writer/model');
    const doc = readWriter(raw);
    if (clean) {
      delete doc.attachments;
      const strip = (n: typeof doc.body) => {
        if (n.marks) n.marks = n.marks.filter((m) => m.type !== 'comment');
        n.content?.forEach(strip);
      };
      strip(doc.body);
    }
    if (data.size) {
      doc.body = fillFields(doc.body, data);
      for (const setup of [doc.setup, doc.setup.first, doc.setup.even])
        if (setup) {
          setup.header = mergeLine(setup.header, data);
          setup.footer = mergeLine(setup.footer, data);
        }
      readWriter(JSON.stringify(doc));
    }
    return saveWriter({ ...doc, id: newId, name });
  }
  if (/\.opensheet$/i.test(f.name)) {
    const { readNative } = await import('../sheets/validate');
    const { saveBook } = await import('../sheets/model');
    const book = readNative(raw);
    if (clean)
      for (const sheet of book.sheets) {
        delete sheet.attachments;
        for (const cell of Object.values(sheet.cells)) delete cell.comment;
      }
    if (data.size) {
      for (const sheet of book.sheets) {
        if (sheet.pivot || sheet.protected) continue;
        for (const cell of Object.values(sheet.cells)) {
          if (cell.input.startsWith('=') || !cell.input.includes('{{')) continue;
          const value = mergeLine(cell.input, data);
          cell.input = /^[=']/.test(value) ? "'" + value : value;
        }
      }
      readNative(JSON.stringify(book));
    }
    return saveBook({ ...book, id: newId, name });
  }
  if (/\.openslides$/i.test(f.name)) {
    const { readDeck, saveDeck } = await import('../slides/model');
    const deck = readDeck(raw);
    if (clean) {
      delete deck.attachments;
      for (const slide of deck.slides) {
        delete slide.comments;
        slide.notes = '';
      }
    }
    if (data.size) {
      const { patchItem } = await import('../slides/editRuns');
      for (const slide of deck.slides) {
        slide.notes = mergeLine(slide.notes, data);
        slide.items = slide.items.map((o) =>
          o.kind === 'text' && o.text.includes('{{')
            ? patchItem(o, { text: mergeLine(o.text, data) })
            : o,
        );
      }
      readDeck(JSON.stringify(deck));
    }
    return saveDeck({ ...deck, id: newId, name });
  }
  throw Error('Choose a Writer, Sheets or Slides project.');
}
