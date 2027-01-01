import { webcrypto } from 'node:crypto';
import { it, expect, vi, afterEach } from 'vitest';
import { blankBook, blankSheet, saveBook } from '../src/features/sheets/model';
import { readNative } from '../src/features/sheets/validate';
import { deck, readDeck, saveDeck } from '../src/features/slides/model';
import {
  defaultSetup,
  paragraph,
  readWriter,
  saveWriter,
  type WriterDocument,
} from '../src/features/writer/model';
import { getFile, putFile, createTextFile, listCards } from '../src/lib/storage';
import { applyBytes, changedBytes, projectLimit } from '../src/features/projects/projectDelta';
import { preparePackage, inspectPackage } from '../src/features/projects/portable';
import { localLinks } from '../src/features/projects/projectLinks';
afterEach(() => vi.unstubAllGlobals());
const secret = 'test project transfer';
it('transfers one changed byte in a 9 MiB document and rejects invalid ranges', () => {
  const before = new Uint8Array(9 * 1024 * 1024).fill(32),
    after = before.slice();
  after[500] = 65;
  const change = changedBytes(before, after)!;
  expect(change.length).toBe(9);
  expect(applyBytes(before, change)[500]).toBe(65);
  expect(changedBytes(after, after)).toBeUndefined();
  expect(() => applyBytes(before, new Uint8Array(8).fill(255))).toThrow();
  expect(() => changedBytes(before, new Uint8Array(projectLimit + 1))).toThrow();
});
it('round trips insertions, deletions and edits inside Unicode bytes', () => {
  const bytes = (s: string) => new TextEncoder().encode(s);
  for (const [from, to] of [
    ['abcd', 'ad'],
    ['a', 'ba'],
    ['நிலா', 'நிலை'],
    ['🌻', '🌼'],
    ['123', '1234'],
  ]) {
    expect(
      new TextDecoder().decode(applyBytes(bytes(from), changedBytes(bytes(from), bytes(to))!)),
    ).toBe(to);
  }
});
it('does not silently remove an attached sheet on another device', () => {
  const b = blankBook();
  b.sheets[0].attachments = [{ id: 'abc', name: 'Record' }];
  expect(() => localLinks({ ...b, sheets: [blankSheet('Other')] }, b)).toThrow(/linked files/);
});
it('checks a protected package before importing independent copies and remaps shared links once', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const file = createTextFile('source.txt');
  file.blob = new Blob(['revision one']);
  file.size = file.blob.size;
  await putFile(file);
  const b = blankBook();
  b.sheets.push(blankSheet('Summary'));
  for (const sheet of b.sheets) sheet.attachments = [{ id: file.id, name: file.name }];
  const original = await saveBook(b);
  const plan = await preparePackage(b, original);
  expect(plan.files).toHaveLength(2);
  const encrypted = await plan.create(secret);
  const count = (await listCards()).length;
  await expect(inspectPackage(encrypted, 'different secret', original, readNative)).rejects.toThrow(
    /passphrase/,
  );
  await expect(
    inspectPackage(new Blob(['fake file']), secret, original, readNative),
  ).rejects.toThrow(/protected/);
  const review = await inspectPackage(encrypted, secret, original, readNative);
  expect(await listCards()).toHaveLength(count);
  const copy = await review.save();
  expect(copy.id).not.toBe(original.id);
  const doc = readNative(await copy.blob.text());
  const id = doc.sheets[0].attachments![0].id;
  expect(id).not.toBe(file.id);
  expect(doc.sheets[1].attachments![0].id).toBe(id);
  expect(await (await getFile(id))?.blob.text()).toBe('revision one');
  expect(await listCards()).toHaveLength(count + 2);
});
it('supports Writer and Slides packages and rejects missing links and mismatched editors', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const f = createTextFile('brief.txt'),
    attachments = [{ id: f.id, name: f.name }];
  const doc: WriterDocument = {
    version: 1,
    id: crypto.randomUUID(),
    name: 'Memo',
    body: { type: 'doc', content: [paragraph('Hello')] },
    setup: defaultSetup,
    attachments,
  };
  const writer = await saveWriter(doc);
  await expect(preparePackage(doc, writer)).rejects.toThrow(/missing/);
  await putFile(f);
  const d = { ...deck(), attachments },
    slides = await saveDeck(d);
  const data = await (await preparePackage(doc, writer)).create(secret);
  await expect(inspectPackage(data, secret, slides, readDeck)).rejects.toThrow(/matching/);
  const copy = await (await inspectPackage(data, secret, writer, readWriter)).save();
  expect(readWriter(await copy.blob.text()).attachments![0].id).not.toBe(f.id);
  const deckData = await (await preparePackage(d, slides)).create(secret);
  const duplicate = await (await inspectPackage(deckData, secret, slides, readDeck)).save();
  expect(readDeck(await duplicate.blob.text()).attachments![0].id).not.toBe(f.id);
});
