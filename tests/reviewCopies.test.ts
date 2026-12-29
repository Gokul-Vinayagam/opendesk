import { it, expect } from 'vitest';
import { matchTables, mergeRows } from '../src/features/workbench/tableMerge';
import { inspectFiles, saveCandidate } from '../src/features/workbench/intake';
import { listCards, getFile } from '../src/lib/storage';
import { applyExtension } from '../src/features/workbench/extensions';
import { digest } from '../src/features/workbench/snapshot';
import { printPdf } from '../src/features/writer/printPdf';
import { PDFDocument, decodePDFRawStream, PDFRawStream } from 'pdf-lib';
it('compares reordered columns by key and requires decisions for changes', () => {
  const rows = [
    ['ID', 'Name'],
    ['1', 'Ada'],
    ['2', 'Ben'],
    ['3', 'Sal'],
  ];
  const result = matchTables(rows, 1, 0, 'Name\tID\nAnn\t1\nBen\t2\nKim\t4\n');
  expect(result.map((r) => r.state)).toEqual([
    'Changed',
    'Unchanged',
    'Current only',
    'Incoming only',
  ]);
  expect(mergeRows(result, new Map()).pending).toBe(1);
  expect(
    mergeRows(
      result,
      new Map([
        ['1', 'Incoming'],
        ['3', 'Omit'],
      ]),
    ),
  ).toEqual({
    data: [
      ['1', 'Ann'],
      ['2', 'Ben'],
      ['4', 'Kim'],
    ],
    pending: 0,
  });
  expect(rows[1]).toEqual(['1', 'Ada']);
  expect(() => matchTables(rows, 1, 0, 'Name\tID\nAnn\t1\nJohn\t 1')).toThrow(/repeats/);
  expect(() => matchTables(rows, 1, 0, 'Name\tName\nAnn\t1')).toThrow(/headings/);
  expect(() => matchTables(rows, 1, 0, 'Name\tID\nAnn\t')).toThrow(/empty/);
  expect(matchTables([['க', '2']], 0, 0, 'க\t2')[0].state).toBe('Unchanged');
});
it('applies ordered table automation and retains all versions of conflicting keys', () => {
  const value = 'Key\tValue\nA\t 1\nA\t1\nB\t2\nA\t2\n';
  const result = applyExtension(value, {
    name: 'Rows',
    version: 1,
    steps: [
      'trim TSV cells',
      'remove exact duplicate TSV records',
      'list conflicting TSV keys',
      'transpose TSV table',
    ],
  });
  expect(result).toBe('Key\tA\tA\nValue\t1\t2');
  expect(() =>
    applyExtension('A\tB\nC', { name: 'Rows', version: 1, steps: ['transpose TSV table'] }),
  ).toThrow(/equal/);
});
it('previews duplicates, checks snapshot contents and refuses a file changed since inspection', async () => {
  function candidate(name: string, value: string) {
    const b = new Blob([value]);
    return { name, size: b.size, type: 'text/plain', arrayBuffer: () => b.arrayBuffer() };
  }
  const signal = new AbortController().signal;
  const name = 'review-' + crypto.randomUUID() + '.txt';
  const first = candidate(name, 'cat');
  const hash = await digest(new Blob(['cat']));
  const result = await inspectFiles(
    [first, first, candidate(hash + '--' + name, 'dog')],
    signal,
    () => {},
  );
  expect(result.map((r) => r.status)).toEqual(['New', 'Duplicate', 'Blocked']);
  const local = await saveCandidate(result[0], signal);
  const changed = candidate(name, 'dog');
  const more = await inspectFiles([first, changed], signal, () => {});
  expect(more.map((r) => r.status)).toEqual(['Already here', 'Different copy']);
  changed.arrayBuffer = () => new Blob(['fox']).arrayBuffer();
  await expect(saveCandidate(more[1], signal)).rejects.toThrow(/changed/);
  expect((await listCards()).filter((f) => f.name === name)).toHaveLength(1);
  expect(await (await getFile(local.id))?.blob.text()).toBe('cat');
});
it('places searchable text in both handout slots and on the next sheet', async () => {
  const image = new Blob([
    Uint8Array.from(
      atob(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      ),
      (c) => c.charCodeAt(0),
    ),
  ]);
  const pages = ['A', 'B', 'C'].map((text) => ({
    image,
    lines: [
      {
        text,
        original: text,
        box: { x0: 0, x1: 20, y0: 0, y1: 20 },
        confidence: 100,
        words: [],
        paragraph: 0,
        block: 0,
      },
    ],
  }));
  const blob = await printPdf(
    { width: 600, height: 800, perSheet: 2, pages, title: 'Test' },
    () => {},
  );
  const doc = await PDFDocument.load(new Uint8Array(await blob.arrayBuffer()));
  expect(doc.getPageCount()).toBe(2);
  expect(doc.getPage(0).getSize()).toEqual({ width: 600, height: 450 });
  const streams = doc.context
    .enumerateIndirectObjects()
    .flatMap(([, obj]) =>
      obj instanceof PDFRawStream
        ? [new TextDecoder().decode(decodePDFRawStream(obj).decode())]
        : [],
    );
  expect(streams.filter((s) => s.includes('beginbfchar'))).toHaveLength(3);
  expect(streams.find((s) => s.includes(' Tm') && s.split(' Tm').length === 3)).toContain('300 ');
});
