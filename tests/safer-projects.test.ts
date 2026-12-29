import { expect, it } from 'vitest';
import { blankBook, saveBook } from '../src/features/sheets/model';
import { readNative } from '../src/features/sheets/validate';
import {
  defaultSetup,
  paragraph,
  plainText,
  saveWriter,
  readWriter,
} from '../src/features/writer/model';
import { deck, item, readDeck, saveDeck } from '../src/features/slides/model';
import {
  ChangedProject,
  getFile,
  putFile,
  createTextFile,
  overwriteFile,
  undoOverwrite,
  toggleStar,
} from '../src/lib/storage';
import { trash, restore } from '../src/lib/recovery';
import { prepare } from '../src/features/projects/native';
import { reconcile } from '../src/features/projects/combine';
import { journal, prefix } from '../src/features/projects/journal';
import { exportResearch } from '../src/features/workbench/researchFiles';
import { extract } from '../src/features/workbench/source';
import { applyExtension } from '../src/features/workbench/extensions';

it('allows just one writer for each saved revision, preserving concurrent stars', async () => {
  const book = blankBook();
  const f = await saveBook(book);
  await toggleStar(book.id);
  const saves = await Promise.allSettled(['A', 'B'].map((name) => saveBook({ ...book, name }, f)));
  expect(saves.filter((s) => s.status === 'fulfilled')).toHaveLength(1);
  expect(saves.find((s) => s.status === 'rejected')?.reason).toBeInstanceOf(ChangedProject);
  const file = await getFile(f.id);
  expect(file?.starred).toBe(true);
  expect(file?.revision).not.toBe(f.revision);
});
it('does not recreate a trashed project or overwrite its restored version', async () => {
  const d = deck(),
    f = await saveDeck(d);
  const bin = await trash(f.id);
  await expect(saveDeck(d, f)).rejects.toBeInstanceOf(ChangedProject);
  expect(await getFile(f.id)).toBeUndefined();
  await restore(bin!.key);
  await expect(saveDeck(d, f)).rejects.toBeInstanceOf(ChangedProject);
});
it('refuses stale PDF overwrite and undo without altering the saved version', async () => {
  const f = createTextFile('a.pdf');
  await putFile(f);
  const next = { ...f, name: 'Updated.pdf' };
  await overwriteFile(next, f);
  await expect(overwriteFile({ ...f }, f)).rejects.toBeInstanceOf(ChangedProject);
  await expect(undoOverwrite(f.id, f)).rejects.toBeInstanceOf(ChangedProject);
  expect((await getFile(f.id))?.name).toBe(next.name);
  expect((await undoOverwrite(f.id, next))?.name).toBe(f.name);
});
it('separates concurrent journals and rejects outdated recovery bases', async () => {
  const d = deck(),
    file = await saveDeck(d);
  const a = journal('slides', d.id),
    b = journal('slides', d.id);
  a.write(d, file);
  b.write({ ...d, name: 'Other' }, file);
  a.clear();
  expect(Object.keys(localStorage).filter((k) => k.startsWith(prefix))).toHaveLength(1);
  const read = journal('slides', d.id);
  expect(read.read({ ...file, revision: 'later' }, readDeck)).toBeUndefined();
  expect(read.read(file, readDeck)?.name).toBe('Other');
  b.clear();
});
it('combines independent writer blocks, attachments and page layout in a third project', async () => {
  const initial = {
    version: 1 as const,
    id: crypto.randomUUID(),
    name: 'Notes',
    setup: defaultSetup,
    body: { type: 'doc', content: [paragraph('1'), paragraph('2')] },
  };
  const base = await saveWriter(initial);
  const copy = await saveWriter({
    ...initial,
    id: crypto.randomUUID(),
    body: { type: 'doc', content: [paragraph('First'), paragraph('2')] },
  });
  const other = await saveWriter(
    {
      ...initial,
      setup: { ...defaultSetup, margin: 25 },
      attachments: [{ id: 'f', name: 'a.pdf' }],
      body: { type: 'doc', content: [paragraph('1'), paragraph('Second')] },
    },
    base,
  );
  const plan = await prepare({ base, copy }, other);
  expect(plan.conflicts).toBe(0);
  const out = await plan.save({});
  expect([copy.id, base.id]).not.toContain(out.id);
  const result = readWriter(await out.blob.text());
  expect(plainText(result.body)).toBe('First\nSecond\n');
  expect(result.setup.margin).toBe(25);
  expect(result.attachments?.[0].id).toBe('f');
});
it('requires a conflict decision for the same cell and preserves independent deletions', async () => {
  const b = blankBook();
  b.sheets[0].cells.B2 = { input: 'Delete' };
  const base = await saveBook(b);
  const mine = readNative(await base.blob.text());
  mine.id = crypto.randomUUID();
  mine.sheets[0].cells = { A1: { input: '=1+2' } };
  const copy = await saveBook(mine);
  b.sheets[0].cells.A1 = { input: '10' };
  b.sheets[0].cells.C1 = { input: 'Budget' };
  const plan = await prepare({ base, copy }, await saveBook(b, base));
  expect(plan.conflicts).toBe(1);
  await expect(plan.save({})).rejects.toThrow(/Select/);
  const out = readNative(await (await plan.save({ 1: 'mine' })).blob.text());
  expect(out.sheets[0].cells).toEqual({ A1: { input: '=1+2' }, C1: { input: 'Budget' } });
});
it('combines independent slide objects with speaker notes', () => {
  const d = deck();
  d.slides[0].items.push(item());
  const a = readDeck(JSON.stringify(d)),
    b = readDeck(JSON.stringify(d));
  a.slides[0].items[0].text = 'A';
  b.slides[0].items[1].text = 'B';
  b.slides[0].notes = 'New notes';
  const result = reconcile(d, a, b);
  expect(result.conflicts).toBe(0);
  const out = readDeck(JSON.stringify(result.doc));
  expect(out.slides[0].notes).toBe('New notes');
  expect(out.slides[0].items.map((o) => o.text)).toEqual(['A', 'B']);
});
it('preserves attributed results in each editable format without activating formulas', async () => {
  const rows = [{ file: createTextFile('=test.txt'), result: '[1] =2+3' }];
  const doc = readWriter(await (await exportResearch(rows, 'Writer')).blob.text());
  expect(plainText(doc.body)).toContain('[1] =2+3');
  const file = await exportResearch(rows, 'Sheets');
  const b = readNative(await file.blob.text());
  expect(b.sheets[0].cells.C2.input).toBe("'=2+3");
  const d = readDeck(await (await exportResearch(rows, 'Slides')).blob.text());
  expect(d.slides[0].notes).toBe('[1] =2+3');
  const locations: string[] = [];
  await extract(file.id, new AbortController().signal, locations);
  expect(locations).toContain(b.sheets[0].name + ' · C2');
});
it('uses saved terms and longest matches in a multilingual batch', () => {
  expect(
    applyExtension(
      'project plan\nfinance',
      { version: 1, name: 'Terms', steps: ['English to Tamil terms'] },
      'finance | நிதி | वित्त',
    ),
  ).toEqual('திட்ட வரைவு\nநிதி');
});
