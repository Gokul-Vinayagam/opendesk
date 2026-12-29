import { getFile } from '../../lib/storage';
export async function fromLocalTemplate(id: string, name: string, clean = false) {
  const f = await getFile(id);
  if (!f || !name.trim() || name.length > 80 || /[\\/]/.test(name))
    throw Error('Choose a local template and a name up to 80 characters without slashes.');
  const raw = await f.blob.text(),
    newId = crypto.randomUUID();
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
    return saveDeck({ ...deck, id: newId, name });
  }
  throw Error('Choose a Writer, Sheets or Slides project.');
}
