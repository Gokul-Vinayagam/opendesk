import { it, expect } from 'vitest';
import { auditRows } from '../src/features/workbench/audit';
import { applyExtension } from '../src/features/workbench/extensions';
import { compareArchive, restoreMissing } from '../src/features/workbench/backupCompare';
import { createTextFile, getFile, putFile } from '../src/lib/storage';
import { trash } from '../src/lib/recovery';
import { fileRoute } from '../src/lib/fileRoute';
it('reports original row numbers, blank keys, mismatches and exact duplicate rows', () => {
  const rows = [['A', 'B'], ['x', '1'], ['x', '1'], [' x', '2'], ['']];
  expect(auditRows(rows, 0, 1, 10).map((r) => [r.row, r.issue])).toEqual([
    [13, 'Duplicate of row 12'],
    [14, 'Key conflicts with row 12'],
    [15, 'Expected 2 columns, found 1 · Missing key'],
  ]);
  expect(
    applyExtension(rows.map((r) => r.join('\t')).join('\n'), {
      name: 'check',
      version: 1,
      steps: ['audit TSV by first column (with header)'],
    }),
  ).toContain('Row 4 · Key conflicts with row 2');
});
it('checks file contents and never overwrites an edit, a trashed file or a concurrent restore', async () => {
  const files = ['a.odt', 'b.rtf', 'c', 'd', 'e'].map((name) => ({
    ...createTextFile(name),
    size: 3,
    blob: new Blob(['one']),
  }));
  for (const f of files.slice(0, 3)) await putFile(f);
  await putFile({ ...files[1], blob: new Blob(['two']) });
  await trash(files[2].id);
  for (const f of files.slice(0, 2)) expect(fileRoute(f)).toContain('/writer/?source=');
  const results = await compareArchive(files, new AbortController().signal, () => {});
  expect(results.map((r) => r.status)).toEqual([
    'Same content',
    'Different content',
    'In trash',
    'Missing',
    'Missing',
  ]);
  await putFile({ ...files[3], blob: new Blob(['new']) });
  expect(await restoreMissing(results, new Set(files.map((f) => f.id)))).toBe(1);
  expect(await (await getFile(files[3].id))?.blob.text()).toBe('new');
  expect(await getFile(files[2].id)).toBeUndefined();
  expect(await (await getFile(files[4].id))?.blob.text()).toBe('one');
});

import { printSheets, orderPages } from '../src/features/writer/printOrder';
it('uses print order before grouping pairs and leaves the last sheet incomplete', () => {
  expect(printSheets(orderPages([1, 2, 3, 4, 5], 'odd', true), 2, 600, 800)).toEqual({
    sheets: [[5, 3], [1]],
    columns: 2,
    rows: 1,
    width: 800,
    height: 600,
  });
  expect(printSheets([1, 2], 2, 800, 600)).toMatchObject({
    columns: 1,
    rows: 2,
    width: 600,
    height: 800,
  });
  expect(printSheets([1, 2, 3, 4, 5], 4, 600, 800).sheets).toEqual([[1, 2, 3, 4], [5]]);
});
