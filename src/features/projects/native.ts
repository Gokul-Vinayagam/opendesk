import { projectLimit } from './projectDelta';
import type { StoredFile } from '../../lib/storage';
import type { Kind } from './journal';
import type { Fork } from './useProject';
import { reconcile, type Decisions } from './combine';
async function codec(kind: Kind) {
  if (kind === 'sheets') {
    const { readNative } = await import('../sheets/validate');
    return {
      read: readNative,
      save: async (raw: string) => (await import('../sheets/model')).saveBook(readNative(raw)),
    };
  }
  if (kind === 'slides') {
    const { readDeck, saveDeck } = await import('../slides/model');
    return { read: readDeck, save: async (raw: string) => saveDeck(readDeck(raw)) };
  }
  const { readWriter, saveWriter } = await import('../writer/model');
  return { read: readWriter, save: async (raw: string) => saveWriter(readWriter(raw)) };
}
export async function saveRecovered(kind: Kind, doc: { name: string }, suffix = ' (recovered)') {
  const tools = await codec(kind);
  return tools.save(
    JSON.stringify({ ...doc, id: crypto.randomUUID(), name: doc.name.slice(0, 85) + suffix }),
  );
}
export async function prepare(fork: Fork, other: StoredFile) {
  const files = [fork.base, fork.copy, other];
  if (files.some((file) => file.size > projectLimit))
    throw Error('Compare files over 24 MiB in split view.');
  const kind = fork.base.name.endsWith('.opensheet')
    ? 'sheets'
    : fork.base.name.endsWith('.openslides')
      ? 'slides'
      : 'writer';
  const { read } = await codec(kind);
  const [base, mine, current] = await Promise.all(
    files.map(async (f) => read(await f.blob.text())),
  );
  const { entries, count, conflicts } = reconcile(base, mine, current);
  return {
    entries,
    count,
    conflicts,
    async save(decisions: Decisions) {
      if (entries.some((e) => e.choice && !decisions[e.choice]))
        throw Error('Select a version for every conflict.');
      const { doc } = reconcile(base, mine, current, decisions);
      return saveRecovered(kind, { ...doc, name: current.name }, ' (combined)');
    },
  };
}
