import { describe, expect, it } from 'vitest';
import {
  createTextFile,
  getFile,
  getSetting,
  listFiles,
  putFile,
  putSetting,
  removeFile,
} from '../src/lib/storage';

describe('local storage', () => {
  it('round-trips files, sorts by newest, deletes and persists settings', async () => {
    const first = { ...createTextFile('first.txt'), updatedAt: 10 };
    const second = { ...createTextFile('second.txt'), updatedAt: 20 };
    expect(first.id).not.toBe(second.id);
    await putFile(first);
    await putFile(second);
    expect((await getFile(first.id))?.name).toBe('first.txt');
    expect((await listFiles()).map((item) => item.id)).toEqual([second.id, first.id]);
    await removeFile(first.id);
    expect(await getFile(first.id)).toBeUndefined();
    await putSetting('theme-test', 'dark');
    expect(await getSetting('theme-test')).toBe('dark');
    await removeFile(second.id);
  });
});

import { overwriteFile, undoOverwrite, hasUndoVersion } from '../src/lib/storage';
it('keeps one undo version when overwriting a file', async () => {
  const original = createTextFile('undo.pdf');
  await putFile(original);
  const edited = { ...original, name: 'saved.pdf', blob: new Blob(['changed']), size: 7 };
  await overwriteFile(edited);
  expect((await getFile(original.id))?.name).toBe('saved.pdf');
  expect(await hasUndoVersion(original.id)).toBe(true);
  expect((await undoOverwrite(original.id))?.name).toBe('undo.pdf');
  expect((await getFile(original.id))?.name).toBe('undo.pdf');
  expect(await hasUndoVersion(original.id)).toBe(false);
  await removeFile(original.id);
});

it('finishes saving while a storage persistence prompt is pending', async () => {
  const pending = new Promise<boolean>(() => {});
  const original = Object.getOwnPropertyDescriptor(navigator, 'storage');
  Object.defineProperty(navigator, 'storage', {
    configurable: true,
    value: { persist: () => pending },
  });
  try {
    await putSetting('persistence-requested', '');
    const file = createTextFile('permission-pending.txt');
    await putFile(file);
    expect((await getFile(file.id))?.name).toBe(file.name);
    await removeFile(file.id);
  } finally {
    if (original) Object.defineProperty(navigator, 'storage', original);
    else Reflect.deleteProperty(navigator, 'storage');
  }
});

it('preserves binary file bytes when storing buffers', async () => {
  const bytes = new Uint8Array([0, 255, 127, 13, 10]);
  const file = {
    ...createTextFile('binary.pdf'),
    type: 'application/pdf',
    blob: new Blob([bytes]),
    size: bytes.length,
  };
  await putFile(file);
  const saved = await getFile(file.id);
  expect(saved?.blob.type).toBe('application/pdf');
  expect(new Uint8Array(await saved!.blob.arrayBuffer())).toEqual(bytes);
  await removeFile(file.id);
});

import { loadHistory, recordConversion } from '../src/features/converter/history';
it('retains earlier conversions when two tabs save before loading history', async () => {
  const entry = (id: string) => ({
    id,
    name: id + '.txt',
    source: 'txt',
    target: 'docx',
    time: Date.now(),
    size: 13,
    files: [id],
  });
  await putSetting('converter-history', JSON.stringify([entry('existing')]));
  await Promise.all([recordConversion(entry('first')), recordConversion(entry('second'))]);
  expect((await loadHistory()).map((row) => row.id).sort()).toEqual([
    'existing',
    'first',
    'second',
  ]);
  const retry = await recordConversion(entry('second'));
  expect(retry).toHaveLength(3);
  expect(retry[0].id).toBe('second');
});
import { listCards, toggleStar } from '../src/lib/storage';
it('indexes metadata across star, overwrite, undo, migration and removal without returning blobs', async () => {
  const f = createTextFile('report.txt');
  await putFile(f);
  await putSetting('file-index-v1:' + f.id, 'invalid');
  const card = async () => (await listCards()).find((c) => c.id === f.id);
  expect(await card()).toEqual(expect.objectContaining({ name: f.name, starred: false }));
  expect(await card()).not.toHaveProperty('blob');
  await toggleStar(f.id);
  await overwriteFile({ ...f, name: 'revision.txt' });
  expect((await card())?.name).toBe('revision.txt');
  await undoOverwrite(f.id);
  expect((await card())?.starred).toBe(true);
  await removeFile(f.id);
  expect(await card()).toBeUndefined();
});
