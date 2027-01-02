import { it, expect } from 'vitest';
import { PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import { replaceContent } from '../src/features/pdf/replaceContent';
import { deck } from '../src/features/slides/model';
import { dimensions, storyboard } from '../src/features/slides/movie';
import { partitionRows } from '../src/features/workbench/audit';
import { loadProfile } from '../src/features/workbench/columnChecks';
import { applyExtension } from '../src/features/workbench/extensions';
import { native } from '../src/features/workbench/review/native';
import { defaultSetup, paragraph, readWriter, plainText } from '../src/features/writer/model';
import { saveLink, readLink, refreshLink } from '../src/features/workbench/deviceLinks';
import { blankBook } from '../src/features/sheets/model';
import { calculate } from '../src/features/sheets/formulas';
import { buildPivot } from '../src/features/sheets/pivot';
import { exportBook, importBook } from '../src/features/sheets/io';
import { strFromU8, unzipSync } from 'fflate';

it('keeps every conflict and duplicate out of the passing group, including first occurrences', () => {
  const rows = [
    ['ID', 'Ref'],
    ['A', 'one'],
    ['B', 'two'],
    [' A ', 'three'],
    ['C', 'two'],
    ['D', 'four'],
    ['D', 'four'],
    ['E', 'five'],
  ];
  const result = partitionRows(rows, 0, 1, 7, [{ kind: 'unique', column: 1, value: '' }]);
  expect(result.passing).toEqual([rows[0], rows[7]]);
  expect(result.excluded).toEqual(rows.slice(0, 7));
  expect(result.issues.map((f) => f.row)).toEqual([11, 12, 14]);
  expect(partitionRows([['OK'], ['']], 0, 0, 0, []).passing).toEqual([['OK']]);
});
it('maps saved checks and the key to reordered unique column headings', () => {
  const raw = JSON.stringify({
    version: 2,
    named: true,
    key: 1,
    columns: ['Price', 'ID'],
    checks: [{ kind: 'number', value: '', column: 0 }],
  });
  expect(loadProfile(raw, ['ID', 'Price'], true)).toMatchObject({
    key: 0,
    moved: true,
    rules: [{ column: 1, kind: 'number' }],
  });
  expect(() => loadProfile(raw, ['Price', 'Price'], true)).toThrow();
  expect(() => loadProfile(raw, ['Price', 'ID'], false)).toThrow();
  expect(() => loadProfile(raw, ['Price', 'Unit'], true)).toThrow();
});
it('keeps the heading and complete unique TSV rows in order', () => {
  expect(
    applyExtension('ID\tName\nA\tAnn\nB\tBinu\nA\tAnne\nC\t\nD\tDevi\n', {
      name: 'Clean',
      version: 1,
      steps: ['keep complete TSV rows with unique keys (with header)'],
    }),
  ).toBe('ID\tName\nB\tBinu\nD\tDevi');
});
it('scales square and portrait movies to even pixels and preserves native widescreen', () => {
  expect(dimensions('gif')).toEqual({ width: 640, height: 360 });
  expect(dimensions('avc', { widthInches: 9, heightInches: 16 })).toEqual({
    width: 720,
    height: 1280,
  });
  expect(dimensions('vp9', { widthInches: 4, heightInches: 3 })).toEqual({
    width: 960,
    height: 720,
  });
  expect(dimensions('gif', { widthInches: 8, heightInches: 8 })).toEqual({
    width: 360,
    height: 360,
  });
  const d = deck();
  d.slides[0].items[0].x = 0;
  expect(() =>
    storyboard(
      { ...d, widthInches: 8, heightInches: 8, restoreFrame: true },
      { format: 'gif', seconds: 2, steps: false, timed: false, transition: 'Cut', loop: true },
    ),
  ).toThrow(/outside/);
});
it('moves only the active remembered checkpoint and never resurrects a forgotten link', async () => {
  const binding = {
    id: 'device',
    handle: { name: 'same.docx' } as FileSystemFileHandle,
    base: 'start',
  };
  const saved = (await saveLink('device', binding))!;
  const latest = (await refreshLink(saved, { ...binding, base: 'second' }))!;
  expect((await readLink('device'))?.base).toBe('second');
  expect(await refreshLink(saved, { ...binding, base: 'third' })).toBeUndefined();
  await saveLink('device', binding);
  expect(await refreshLink(latest, binding)).toBeUndefined();
  await saveLink('device');
  expect(await refreshLink(saved, binding)).toBeUndefined();
  expect(await readLink('device')).toBeUndefined();
});
const table = (...values: string[]) =>
  new Blob([
    JSON.stringify({
      name: 'Table',
      id: 'doc',
      version: 1,
      setup: defaultSetup,
      body: {
        type: 'doc',
        content: [
          {
            type: 'table',
            content: values.map((text) => ({
              type: 'tableRow',
              content: [{ type: 'tableCell', content: [paragraph(text)] }],
            })),
          },
        ],
      },
    }),
  ]);
it('reviews individual row additions and removals around stable Writer rows', async () => {
  const small = table('A', 'D'),
    large = table('A', 'B', 'C', 'D');
  for (const [left, right] of [
    [small, large],
    [large, small],
  ]) {
    const result = await native({
      id: 'copy',
      name: 'Review',
      ext: 'opendoc',
      left,
      right,
      chosen: [0],
    });
    expect(result.items).toHaveLength(2);
    const doc = readWriter(await result.blob!.text());
    expect(plainText(doc.body).replace(/\s/g, '')).toBe(left === small ? 'ABD' : 'ACD');
  }
});
it('edits common unencoded base font text and refuses divergent single quotes and accents', async () => {
  const doc = await PDFDocument.create(),
    page = doc.addPage();
  page.node.setFontDictionary(
    PDFName.of('F'),
    doc.context.register(
      doc.context.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica' }),
    ),
  );
  page.node.set(
    PDFName.of('Contents'),
    doc.context.register(doc.context.flateStream('BT /F 10 Tf (Invoice) Tj ET')),
  );
  const bytes = (await doc.save()).slice().buffer;
  const replace = (text: string) =>
    replaceContent(bytes, { kind: 'text', page: 0, find: 'Invoice', text });
  const copy = await PDFDocument.load(await replace('Paid'));
  const contents = copy.getPage(0).node.Contents()!;
  const raw = copy.context.lookup('asArray' in contents ? contents.asArray()[0] : contents);
  if (!(raw instanceof PDFRawStream)) throw Error();
  expect(new TextDecoder().decode(decodePDFRawStream(raw).decode())).toContain('<50616964> Tj');
  for (const text of ["D'", 'é', '`']) await expect(replace(text)).rejects.toThrow();
});
it('keeps boolean row and column items as typed values in an XLSX pivot cache', async () => {
  const b = blankBook(),
    s = b.sheets[0];
  [
    ['Ok', 'Sent', 'Qty'],
    ['TRUE', 'FALSE', '5'],
    ['FALSE', 'TRUE', '6'],
  ].forEach((row, i) =>
    row.forEach((input, j) => {
      s.cells['ABC'[j] + (i + 1)] = { input };
    }),
  );
  b.sheets.push(
    buildPivot(
      b,
      {
        source: s.id,
        range: 'A1:C3',
        row: 0,
        column: 1,
        value: 2,
        metric: 'sum',
        order: 'label',
        share: 'value',
        totals: true,
        filtered: false,
      },
      calculate(b),
    ),
  );
  const data = await exportBook(b, calculate(b), 'xlsx', false, false, true)[0].blob.arrayBuffer();
  const xml = strFromU8(unzipSync(new Uint8Array(data))['xl/pivotCache/pivotCacheDefinition2.xml']);
  expect(xml.match(/<b v="[01]"\/>/g)).toHaveLength(4);
  expect(importBook(data, 'book.xlsx').sheets[1].pivot).toMatchObject({ row: 0, column: 1 });
});
