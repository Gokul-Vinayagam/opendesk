import { expect, it } from 'vitest';
import { combineLive, incoming } from '../src/features/projects/liveMerge';
import { blankBook, saveBook } from '../src/features/sheets/model';
import { readNative } from '../src/features/sheets/validate';
import {
  defaultSetup,
  paragraph,
  readWriter,
  type WriterDocument,
} from '../src/features/writer/model';
import { deck, item, readDeck } from '../src/features/slides/model';

it('retains formulas and styles for independent cells and refuses overlapping changes', () => {
  const base = blankBook(),
    mine = structuredClone(base),
    remote = structuredClone(base);
  mine.sheets[0].cells.A1 = { input: '=B1*5' };
  remote.sheets[0].cells.B1 = { input: '4', style: { bold: true } };
  expect(combineLive(base, mine, remote, readNative)?.sheets[0].cells).toEqual({
    A1: { input: '=B1*5' },
    B1: { input: '4', style: { bold: true } },
  });
  remote.sheets[0].cells.A1 = { input: '23' };
  expect(combineLive(base, mine, remote, readNative)).toBeUndefined();
});
it('does not apply stale edits across structural changes, protection or renames', () => {
  const base = blankBook(),
    mine = structuredClone(base),
    remote = structuredClone(base);
  mine.sheets[0].cells.B1 = { input: '2' };
  remote.sheets[0].rows++;
  expect(combineLive(base, mine, remote, readNative)).toBeUndefined();
  remote.sheets[0].rows--;
  remote.sheets[0].protected = true;
  expect(combineLive(base, mine, remote, readNative)).toBeUndefined();
  expect(combineLive(base, mine, { ...base, name: 'Revised' }, readNative)).toBeUndefined();
});
it('keeps formatted Writer blocks and layout, refuses ambiguous reorders', () => {
  const make = (a: string, b: string): WriterDocument => ({
    version: 1,
    id: 'notes',
    name: 'Draft',
    setup: defaultSetup,
    body: { type: 'doc', content: [paragraph(a), paragraph(b)] },
  });
  const base = make('A', 'B'),
    mine = make('Title', 'B'),
    remote = make('A', 'Body');
  mine.body.content![0].content![0].marks = [{ type: 'bold' }];
  remote.setup = { ...defaultSetup, landscape: true };
  const result = combineLive(base, mine, remote, readWriter);
  expect(result?.body.content).toEqual([mine.body.content![0], remote.body.content![1]]);
  expect(result?.setup.landscape).toBe(true);
  expect(combineLive(base, mine, make('B', 'A'), readWriter)).toBeUndefined();
});
it('keeps independent slide object geometry and notes, refusing same-object collisions', () => {
  const base = deck();
  base.slides[0].items.push(item());
  const mine = structuredClone(base),
    remote = structuredClone(base);
  mine.slides[0].items[0].x = 105;
  remote.slides[0].notes = 'Check crop';
  remote.slides[0].items[1].width = 400;
  const result = combineLive(base, mine, remote, readDeck);
  expect(result?.slides[0].notes).toBe('Check crop');
  expect(result?.slides[0].items[0].x).toBe(105);
  expect(result?.slides[0].items[1].width).toBe(400);
  remote.slides[0].items[0].x = 200;
  expect(combineLive(base, mine, remote, readDeck)).toBeUndefined();
});
it('rejects deleted, oversized, invalid and substituted native projects', async () => {
  const f = await saveBook(blankBook());
  await expect(incoming(f, undefined, readNative)).rejects.toThrow(/removed/);
  await expect(incoming(f, { ...f, size: 24 * 1024 * 1024 + 1 }, readNative)).rejects.toThrow(
    /24 MiB/,
  );
  await expect(incoming(f, { ...f, blob: new Blob(['{}']) }, readNative)).rejects.toThrow();
  await expect(
    incoming(f, { ...f, blob: new Blob([JSON.stringify(blankBook())]) }, readNative),
  ).rejects.toThrow(/ID/);
});
