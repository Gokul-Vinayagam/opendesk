import { expect, it } from 'vitest';
import { defaults, cleanRows, reviewedRows } from '../src/features/workbench/cleanRows';
import { applyExtension } from '../src/features/workbench/extensions';

it('keeps rejected replacements and deletions at their original positions across pages', () => {
  const source = [['Heading'], ...Array.from({ length: 13 }, (_, i) => [' ' + i + ' ']), [' 2 ']];
  const preview = cleanRows(source, 1, { ...defaults, trim: true, duplicates: true });
  expect(reviewedRows(source, preview.changes, new Set()).output).toEqual(preview.output);
  const result = reviewedRows(source, preview.changes, new Set([1, 12, 14]));
  expect(result).toMatchObject({ affected: 11, removed: 0, tooLarge: false });
  expect(result.output[0]).toEqual(['Heading']);
  expect(result.output[1]).toEqual([' 0 ']);
  expect(result.output[2]).toEqual(['1']);
  expect(result.output[12]).toEqual([' 11 ']);
  expect(result.output[14]).toEqual([' 2 ']);
  expect(source[2]).toEqual([' 1 ']);
});
it('cleans optional break characters in records only and preserves script joiners', () => {
  const input = 'A\u00adB\tC\nre\u00adport\t1\u200b0\nक्\u200dष\tA\u200cB';
  expect(
    applyExtension(input, {
      name: 'clean',
      version: 1,
      steps: ['remove soft hyphens and zero-width spaces from TSV records'],
    }),
  ).toBe('A\u00adB\tC\nreport\t10\nक्\u200dष\tA\u200cB');
});
it('checks the size again if a user keeps an original long row', () => {
  const source = [['x'.repeat(300000)], ['y']];
  const choices = [
    { index: 0, before: source[0], after: ['short'] },
    { index: 1, before: source[1], after: ['z'.repeat(300000)] },
  ];
  expect(reviewedRows(source, choices, new Set([0])).tooLarge).toBe(true);
});
