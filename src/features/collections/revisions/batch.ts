import { database, encode, info, metaKey, type StoredRecord } from '../../../lib/database';
import { getFile, type FileInfo, type StoredFile } from '../../../lib/storage';
import { workerRequest } from '../../converter/worker';
import { combine, revise } from '../../workbench/draft';
import { Revision, type Rules } from './rules';
import type { Output } from './transform';
export type Ready = { source: StoredFile; output: Output };
export type Row = { name: string; ready?: Ready; notice?: string };
function verify(expected: FileInfo, current?: FileInfo) {
  if (
    !current ||
    current.id !== expected.id ||
    current.revision !== expected.revision ||
    current.updatedAt !== expected.updatedAt ||
    current.name !== expected.name ||
    current.type !== expected.type ||
    current.size !== expected.size
  )
    throw Error(expected.name + ' changed or was removed. Refresh and preview again.');
}
export async function preview(
  files: FileInfo[],
  rules: Rules,
  signal: AbortSignal,
  progress: (text: string) => void,
) {
  new Revision(rules);
  if (files.length > 50 || files.reduce((n, f) => n + f.size, 0) > 30000000)
    throw Error('Select up to 50 files and 30 MB total.');
  let bytes = 0,
    worker: Worker | undefined;
  const rows: Row[] = [];
  try {
    for (const [i, f] of files.entries()) {
      signal.throwIfAborted();
      progress(i + 1 + ' / ' + files.length + ' · ' + f.name);
      try {
        const file = await getFile(f.id);
        verify(f, file);
        if (!file) continue;
        const payload = { file, rules };
        const output = /\.(docx|xlsx|pptx)$/i.test(f.name)
          ? await (await import('./office')).office(payload, signal)
          : await workerRequest<Output | undefined>(
              () => {
                const w =
                  worker ??
                  new Worker(new URL('./revise.worker.ts', import.meta.url), { type: 'module' });
                worker = undefined;
                return w;
              },
              payload,
              signal,
              () => {},
              (w) => {
                worker = w;
              },
            );
        signal.throwIfAborted();
        if (!output) rows.push({ name: f.name, notice: 'No editable matches.' });
        else if (bytes + output.blob.size > 30000000)
          rows.push({ name: f.name, notice: 'Copy would exceed 30 MB batch limit.' });
        else {
          bytes += output.blob.size;
          rows.push({ name: f.name, ready: { source: file, output } });
        }
      } catch (e) {
        signal.throwIfAborted();
        rows.push({
          name: f.name,
          notice: e instanceof Error ? e.message : 'Could not prepare this file.',
        });
      }
    }
    return rows;
  } finally {
    worker?.terminate();
  }
}
function draft(rows: Ready[]) {
  const room = 'Review ' + crypto.randomUUID().slice(0, 12);
  const report = rows
    .map(({ source, output }) =>
      [
        source.name + ' → ' + output.name + ' (' + output.count + ')',
        ...output.samples.map((s) => s.where + ' · ' + s.before + ' → ' + s.after),
      ].join('\n'),
    )
    .join('\n\n');
  const text =
    'Review revised copies\n\n' + (report.length > 12000 ? report.slice(0, 12000) + '…' : report);
  return { room, data: JSON.stringify([revise(combine(), text, 'OpenDesk')]) };
}

export async function saveReviewed(rows: Ready[], withDraft: boolean) {
  if (!rows.length) throw Error('Choose at least one copy.');
  const review = withDraft ? draft(rows) : undefined;
  const copies = rows.map(({ output: o }) => ({
    id: o.id,
    name: o.name,
    type: o.blob.type,
    blob: o.blob,
    size: o.blob.size,
    updatedAt: Date.now(),
    revision: crypto.randomUUID(),
    starred: false,
  }));
  const records = await Promise.all(copies.map(encode));
  const originals = await Promise.all(rows.map((r) => r.source.blob.arrayBuffer()));
  const db = await database(),
    tx = db.transaction(['files', 'settings'], 'readwrite');
  const settings = tx.objectStore('settings'),
    files = tx.objectStore('files');
  try {
    for (const [i, { source }] of rows.entries()) {
      const current: StoredRecord | undefined = await files.get(source.id);
      verify(source, current);
      // Legacy saves can have equal timestamps and sizes without a revision token.
      if (current?.data) {
        const before = new Uint8Array(originals[i]),
          now = new Uint8Array(current.data);
        if (before.length !== now.length || !before.every((v, j) => now[j] === v))
          throw Error(source.name + ' changed. Preview again.');
      }
      await files.add(records[i]);
      await settings.add(JSON.stringify(info(copies[i])), metaKey(copies[i].id));
    }
    if (review) await settings.add(review.data, 'draft-v1:' + review.room);
    await tx.done;
  } catch (e) {
    try {
      tx.abort();
    } catch {
      /* Transaction already aborted. */
    }
    await tx.done.catch(() => {});
    throw e;
  }
  return { copies: copies.map(info), room: review?.room };
}
