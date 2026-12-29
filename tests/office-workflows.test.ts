import { it, expect, vi } from 'vitest';
import { blankBook } from '../src/features/sheets/model';
import { calculate } from '../src/features/sheets/formulas';
import { aggregate } from '../src/features/sheets/pivotMetrics';
import { buildPivot } from '../src/features/sheets/pivot';
import { moveSpacing } from '../src/features/pdf/textOperator';
import { answersFromRow } from '../src/features/pdf/formData';
import { repair } from '../src/features/ocr/repairTools';
import { createTextFile, putFile, getFile } from '../src/lib/storage';
import { combineNamed } from '../src/lib/profileBackup';
import { snapshots, retrieve } from '../src/lib/recovery';
import { digest } from '../src/features/workbench/snapshot';
import { pullUpdate } from '../src/features/workbench/deviceUpdate';
import { fromLocalTemplate } from '../src/features/workbench/templateFile';
import { deck, saveDeck, readDeck } from '../src/features/slides/model';
import { analyze } from '../src/features/workbench/analysis';
import { applyExtension } from '../src/features/workbench/extensions';
import { proof } from '../src/features/workbench/language';
import { idleWorker } from '../src/features/converter/idleWorker';
it('sorts whole columns using two horizontal keys and handles escaped case-insensitive delimiters', () => {
  const b = blankBook(),
    s = b.sheets[0];
  s.cells = {
    A1: { input: '2' },
    B1: { input: '1' },
    C1: { input: '1' },
    A2: { input: '5' },
    B2: { input: '4' },
    C2: { input: '6' },
    A4: { input: '=SORTBY(A1:C2,A1:C1,1,A2:C2,-1)' },
    A7: { input: '=TEXTSPLIT("one.Atwo.athree",".a",,0,1)' },
    A9: { input: '=SORTBY(A1:C2,A1:C1,1,A1:A2,1)' },
  };
  expect(calculate(b)[s.id]).toMatchObject({
    A4: 1,
    B4: 1,
    C4: 2,
    A5: 6,
    B5: 4,
    C5: 5,
    A7: 'one',
    B7: 'two',
    C7: 'three',
    A9: '#VALUE!',
  });
});
it('groups subgroup dates and measures spread independently of totals', () => {
  const b = blankBook(),
    s = b.sheets[0];
  s.cells = {
    A1: { input: 'Team' },
    B1: { input: 'Date' },
    C1: { input: 'Value' },
    A2: { input: 'X' },
    B2: { input: '2026-02-02' },
    C2: { input: '2' },
    A3: { input: 'X' },
    B3: { input: '2026-02-09' },
    C3: { input: '6' },
  };
  const result = buildPivot(
    b,
    {
      source: s.id,
      range: 'A1:C3',
      row: 0,
      detail: 1,
      detailGroup: 'month',
      value: 2,
      metric: 'sum',
      totals: true,
      order: 'source',
      filtered: false,
      share: 'value',
    },
    calculate(b),
  );
  expect(result.cells.A3.input).toContain('2026-02');
  expect(result.cells.B4.input).toBe('8');
  expect(aggregate([1, 2, 3, 4, 100], 'median absolute deviation')).toEqual(1);
  expect(aggregate([1, 2, 3, 4, 100], 'interquartile range')).toBe(2);
  expect(aggregate([0, 100], '95th percentile')).toBe(95);
});
it('remaps adjustments only outside changed glyph spans', () => {
  const markers = [
    { at: 2, value: '-30' },
    { at: 6, value: '20' },
  ];
  expect(moveSpacing(markers, 'ABCDAA', 'A', 'xx')).toEqual([
    { at: 3, value: '-30' },
    { at: 9, value: '20' },
  ]);
  expect(moveSpacing(markers, 'ABCDAA', 'BC', 'x')).toBeUndefined();
});
it('applies a chosen header row without taking other headers or data', () => {
  const fields = [
    { name: 'OK', kind: 'checkbox' as const, readOnly: false, options: [], value: false },
  ];
  const data = { A1: 'OK', A12: 'no', B11: 'OK', B12: 'yes' };
  expect(answersFromRow(fields, data, 12, 11)).toEqual([{ name: 'OK', value: true }]);
  expect(() => answersFromRow(fields, data, 12, 12)).toThrow();
});
it('joins wrapped OCR records but respects page gaps and headers', () => {
  const rows = [
    ['ID', 'Name'],
    ['1', 'Ann'],
    ['', 'Marie'],
    ['', 'Jones'],
    ['', ''],
    ['', 'Page 2'],
    ['2', 'Sam'],
  ];
  expect(repair(rows, 'wraps', 0)).toBe('ID\tName\n1\tAnn Marie Jones\n\t\n\tPage 2\n2\tSam');
  expect(rows[1][1]).toBe('Ann');
});
it('merges named settings without collisions or exceeding capacity', () => {
  const rows = JSON.parse(
    combineNamed('[{"name":"memo","v":1}]', '[{"name":"Memo"},{"name":"New"},{"name":"Extra"}]', 2),
  );
  expect(rows).toEqual([{ name: 'memo', v: 1 }, { name: 'New' }]);
});
it('verifies linked updates and saves a recoverable checkpoint, refusing new conflicts', async () => {
  const local = createTextFile('Order.txt');
  const original = new Blob(['Before']);
  await putFile({ ...local, blob: original, size: original.size });
  const file = new File(['Updated'], local.name),
    hash = await digest(file);
  const link = {
    id: local.id,
    base: await digest(original),
    handle: { getFile: async () => file } as FileSystemFileHandle,
  };
  await expect(pullUpdate(link, 'stale')).rejects.toThrow(/changed/);
  expect(await pullUpdate(link, hash)).toBe(hash);
  expect(await (await getFile(local.id))?.blob.text()).toBe('Updated');
  const old = (await snapshots()).find((s) => s.id === local.id)!;
  expect(await (await retrieve(old.key)).blob.text()).toBe('Before');
  await expect(pullUpdate(link, hash)).rejects.toThrow(/changed/);
});
it('removes speaker material only from a clean template copy', async () => {
  const d = deck();
  d.slides[0].notes = 'Private';
  d.slides[0].comments = [{ id: '1', text: 'Internal', author: 'Me' }];
  const src = await saveDeck(d),
    copy = await fromLocalTemplate(src.id, 'New', true);
  const out = readDeck(await copy.blob.text());
  expect(out.slides[0].notes).toBe('');
  expect(out.slides[0].comments).toBeUndefined();
  expect(readDeck(await (await getFile(src.id))!.blob.text()).slides[0].notes).toBe('Private');
});
it('combines topic filters with phrase and exclusion and runs language steps', () => {
  const text = 'Budget approved. Budget pending. Budget overdue draft. What now?';
  expect(analyze(text, 'type:risk type:decision "budget" -draft').results).toBe(
    '[1] Budget approved.\n\n[2] Budget pending.',
  );
  expect(applyExtension(text, { version: 1, name: 'Q', steps: ['extract questions'] })).toBe(
    'What now?',
  );
  expect(proof('We recieved a honest reply.')).toBe('We received an honest reply.');
});
it('keeps one idle worker per tool and releases it on timeout', () => {
  vi.useFakeTimers();
  try {
    const create = () => ({ terminate: vi.fn() }) as unknown as Worker;
    const pool = idleWorker(create);
    const a = pool.acquire(),
      b = pool.acquire();
    pool.release(a);
    pool.release(b);
    expect(b.terminate).toHaveBeenCalledOnce();
    expect(pool.acquire()).toBe(a);
    pool.release(a);
    vi.advanceTimersByTime(30001);
    expect(a.terminate).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});
