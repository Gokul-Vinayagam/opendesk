import { it, expect } from 'vitest';
import { groups, revise, compare, excerpt, scan } from '../src/features/collections/library';
import { createOutput, summarize } from '../src/features/collections/build';
import { createTextFile, getFile, putFile } from '../src/lib/storage';
import { readWriter, plainText } from '../src/features/writer/model';
import { readDeck } from '../src/features/slides/model';
import { readNative } from '../src/features/sheets/validate';
import { extract } from '../src/features/workbench/source';
const signal = new AbortController().signal;
it('preserves concurrent changes, deduplicates IDs and rejects duplicate collection names', async () => {
  const [group] = await revise({ action: 'new', name: 'Reports', ids: ['1', '1'] });
  const { id } = group;
  await Promise.all(['2', '3'].map((x) => revise({ action: 'add', id, ids: [x] })));
  expect((await groups())[0].ids.sort()).toEqual(['1', '2', '3']);
  await expect(revise({ action: 'new', name: ' Reports ', ids: [] })).rejects.toThrow(/in use/);
  await revise({ action: 'remove', id, ids: ['3'] });
  expect((await revise({ action: 'rename', id, name: 'Notes' }))[0].ids).toHaveLength(2);
  expect(await revise({ action: 'delete', id })).toEqual([]);
});
it('preserves line order when comparing repeated passages and respects whitespace controls', () => {
  expect(compare('a\na\nb', 'a\nb\nc', false).map((l) => l.kind)).toEqual([
    'same',
    'remove',
    'same',
    'add',
  ]);
  expect(compare('One    two', 'One two', true)[0].kind).toBe('same');
  expect(() => compare('x\n'.repeat(1501), 'y', false)).toThrow(/1,500/);
  expect(excerpt('பக்கம்   ஒன்று\nReport', 'ஒன்று report')?.hit).toBe('ஒன்று Report');
});
it('keeps the original, exports valid editable native files and preserves literal spreadsheet text', async () => {
  const blob = new Blob(['New forecast. Action by Friday.']);
  const f = { ...createTextFile('=example.txt'), blob, size: blob.size };
  await putFile(f);
  const row = await summarize(f, signal);
  expect(row.actions).toContain('Friday');
  row.actions = '=1+1\nAction by Friday.';
  for (const mode of ['Writer brief', 'Sheets tracker', 'Slides deck'] as const) {
    const url = await createOutput(mode, 'Project', [row]);
    const id = url.split('=')[1];
    const raw = (await getFile(id))!;
    const json = await raw.blob.text();
    if (mode === 'Writer brief') expect(plainText(readWriter(json).body)).toContain('forecast');
    if (mode === 'Sheets tracker') {
      const book = readNative(json);
      expect(book.sheets[1].cells.A2.input).toBe("'=1+1");
      expect(book.sheets[1].rules[0].values).toContain('Done');
    }
    if (mode === 'Slides deck') expect(readDeck(json).slides[1].notes).toContain('forecast');
    expect(await extract(id, signal)).toContain('forecast');
  }
  expect(await (await getFile(f.id))?.blob.text()).toBe('New forecast. Action by Friday.');
});
it('cancels content reads and isolates unavailable files', async () => {
  const f = createTextFile('unknown.txt');
  const aborted = new AbortController();
  aborted.abort();
  await expect(scan([f], 'word', aborted.signal, () => {})).rejects.toThrow();
  await scan([f], 'word', signal, (_, missed) => expect(missed).toBe(1));
});
