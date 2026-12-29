import { getFile } from '../../lib/storage';
export async function fromLocalTemplate(id: string, name: string) {
  const f = await getFile(id);
  if (!f || !name.trim() || name.length > 80 || /[\\/]/.test(name))
    throw Error('Choose a local template and a name up to 80 characters without slashes.');
  const raw = await f.blob.text(),
    newId = crypto.randomUUID();
  if (/\.opendoc$/i.test(f.name)) {
    const { readWriter, saveWriter } = await import('../writer/model');
    return saveWriter({ ...readWriter(raw), id: newId, name });
  }
  if (/\.opensheet$/i.test(f.name)) {
    const { readNative } = await import('../sheets/validate');
    const { saveBook } = await import('../sheets/model');
    return saveBook({ ...readNative(raw), id: newId, name });
  }
  if (/\.openslides$/i.test(f.name)) {
    const { readDeck, saveDeck } = await import('../slides/model');
    return saveDeck({ ...readDeck(raw), id: newId, name });
  }
  throw Error('Choose a Writer, Sheets or Slides project.');
}
