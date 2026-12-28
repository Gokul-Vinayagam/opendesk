import { it, expect } from 'vitest';
import { analyze } from '../src/features/workbench/analysis';
import { sample, parseExtension, applyExtension } from '../src/features/workbench/extensions';
import { mergeNotes, latestNotes } from '../src/features/workbench/notes';
it('retrieves source passages, withholds unrelated answers and handles Unicode', () => {
  const source = 'Design is complete. Submit the budget by Friday. புதிய தகவல்.';
  expect(analyze(source, 'budget').results).toBe('[2] Submit the budget by Friday.');
  expect(analyze(source, 'தகவல்').results).toContain('[3]');
  expect(analyze(source, 'dolphins').results).toBe('');
  expect(analyze(source).actions).toContain('Friday');
});
it('keeps concurrent notes and rejects revisions of unknown notes', () => {
  const a = { id: crypto.randomUUID(), parent: '', author: 'A', body: 'first' };
  const b = { ...a, id: crypto.randomUUID(), parent: a.id, body: 'one' };
  const c = { ...b, id: crypto.randomUUID(), body: 'two' };
  expect(latestNotes(mergeNotes([a, b], [a, c]))).toEqual([b, c]);
  expect(() => mergeNotes([b])).toThrow();
  expect(() => mergeNotes([a, { ...a, body: 'different' }])).toThrow();
});
it('installs allowlisted extensions and rejects executable fields', () => {
  expect(applyExtension(' B \n\n B\nC', parseExtension(JSON.stringify(sample)))).toBe('1. B\n2. C');
  expect(() => parseExtension(JSON.stringify({ ...sample, code: 'external' }))).toThrow();
  expect(() => parseExtension(JSON.stringify({ ...sample, steps: ['unknown'] }))).toThrow();
});
