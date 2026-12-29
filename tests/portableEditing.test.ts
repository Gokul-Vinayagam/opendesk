import { it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { PDFDocument, PDFName, PDFDict, PDFRawStream } from 'pdf-lib';
import { replaceContent } from '../src/features/pdf/replaceContent';
import { filledArchive } from '../src/features/pdf/formBatch';
import { footerInfo } from '../src/features/writer/docxSetup';
import { descendants, xmlDocument } from '../src/features/converter/xml';
import { inheritedLabels } from '../src/features/converter/pptxText';
import { fillFrame } from '../src/features/slides/crop';
import { blankBook, saveBook } from '../src/features/sheets/model';
import { calculate } from '../src/features/sheets/formulas';
import { aggregate } from '../src/features/sheets/pivotMetrics';
import { bodySpans } from '../src/features/ocr/headerSpans';
import { discoverFields, differences } from '../src/features/workbench/projectText';
import { sharedPhrases } from '../src/features/workbench/sharedPhrases';
import { filterRows } from '../src/features/workbench/sharedGrid';
import { applyExtension } from '../src/features/workbench/extensions';
import { getSetting, putSetting } from '../src/lib/storage';
import { exportLibrary, unpackLibrary, restoreLibrary } from '../src/lib/backup';

it('imports simple sequential Word fields and strips cached values', () => {
  const xml =
    '<f><p><r><t>Chapter </t></r><fldSimple instr="PAGE"><r><t>4</t></r></fldSimple><r><t> / </t></r><fldSimple instr="NUMPAGES"><r><t>9</t></r></fldSimple></p></f>';
  expect(footerInfo(xml)).toMatchObject({ text: 'Chapter', numbers: true, totalPages: true });
  expect(footerInfo(xml.replace(' / ', ' confidential ')).numbers).toBe(false);
});
it('respects master numbering, local overrides and aspect ratios', () => {
  const master = xmlDocument(
    '<sldMaster><txStyles><bodyStyle><lvl1pPr><buAutoNum type="romanUcPeriod" startAt="3"/></lvl1pPr></bodyStyle></txStyles></sldMaster>',
  );
  const shape = xmlDocument(
    '<sp><ph type="body"/><txBody><p/><p/><p><pPr><buNone/></pPr></p></txBody></sp>',
  ).documentElement;
  expect(inheritedLabels(shape, descendants(shape, 'p'), undefined, master)).toEqual([
    'III. ',
    'IV. ',
    '',
  ]);
  expect(fillFrame(2, 1)).toMatchObject({ l: 25000, r: 25000, t: 0, b: 0 });
  expect(fillFrame(1, 2)).toMatchObject({ t: 25000, b: 25000 });
});
it('inverts a matrix with row swapping and flags singular inputs', () => {
  const b = blankBook(),
    s = b.sheets[0];
  s.cells = {
    A1: { input: '0' },
    A2: { input: '2' },
    B1: { input: '4' },
    B2: { input: '0' },
    C1: { input: '=MINVERSE(A1:B2)' },
    E1: { input: '=MINVERSE(SEQUENCE(2,2,1,0))' },
  };
  expect(calculate(b)[s.id]).toMatchObject({ C1: 0, C2: 0.25, D1: 0.5, D2: 0, E1: '#NUM!' });
  expect(aggregate([1, 4], 'geometric mean')).toBeCloseTo(2);
  expect(aggregate([1, 4], 'harmonic mean')).toBeCloseTo(1.6);
  expect(aggregate([0, 1, '', -4], 'negative count')).toBe(1);
});
it('never merges through a source page boundary or blank row', () => {
  expect(
    bodySpans(
      [
        ['1', 'Header', 'Qty'],
        ['1', 'Item', '2'],
        ['1', '', '3'],
        ['2', '', '5'],
        ['2', 'Other', '4'],
        ['2', '', ''],
        ['2', '', '3'],
      ],
      1,
      true,
    ),
  ).toEqual([{ r: 1, end: 2, column: 1 }]);
});
it('replaces all page uses of an image resource without adding duplicate keys', async () => {
  const d = await PDFDocument.create(),
    page = d.addPage(),
    key = PDFName.of('Logo');
  const img = await d.embedPng(new Uint8Array(await readFile('public/icon-192.png')));
  page.node.setXObject(key, img.ref);
  page.node.set(
    PDFName.of('Contents'),
    d.context.register(d.context.flateStream('/Logo Do\n/Logo Do')),
  );
  const bytes = await replaceContent((await d.save()).slice().buffer, {
    kind: 'image',
    page: 0,
    ordinal: 1,
    allUses: true,
    image: 'data:image/png;base64,' + (await readFile('public/icon-512.png')).toString('base64'),
  });
  const copy = await PDFDocument.load(bytes),
    objects = copy.getPage(0).node.Resources()!.lookup(PDFName.of('XObject'), PDFDict);
  expect(objects.keys()).toHaveLength(1);
  const stream = objects.lookup(key);
  if (!(stream instanceof PDFRawStream)) throw Error('Missing image stream.');
  expect(stream.dict.get(PDFName.of('Width'))?.toString()).toBe('512');
});
it('combines batch rows into one flattened PDF', async () => {
  const doc = await PDFDocument.create();
  doc.getForm().createTextField('Name').addToPage(doc.addPage());
  const output = await filledArchive(
    (await doc.save()).slice().buffer,
    ['Anna', 'Dev'].map((value) => [{ name: 'Name', value }]),
    2,
    false,
    true,
  );
  const copy = await PDFDocument.load(output);
  expect(copy.getPageCount()).toBe(2);
  expect(copy.getForm().getFields()).toHaveLength(0);
});
it('discovers fields, skips formulas and keeps existing values', async () => {
  const b = blankBook();
  b.sheets[0].cells = { A1: { input: '{{Name}} {{City}}' }, A2: { input: '="{{No}}"' } };
  const f = await saveBook(b);
  expect(await discoverFields(f.id, 'Name=Jin')).toEqual({ count: 1, result: 'Name=Jin\nCity=' });
});
it('backs up translation memory by explicit choice and merges without overwrites', async () => {
  await putSetting('translation-pairs', 'A|old\nB|new');
  const f = await saveBook(blankBook());
  expect(
    (await unpackLibrary(await exportLibrary(true, [f.id]))).profile?.['translation-pairs'],
  ).toBeUndefined();
  const files = await unpackLibrary(await exportLibrary(true, [f.id], true));
  await putSetting('translation-pairs', 'A|current');
  await restoreLibrary(files, true, true);
  expect(await getSetting('translation-pairs')).toBe('A|current\nB\tnew');
});
it('compares changed regions, ranks repeated phrases and handles numeric filters', () => {
  expect(differences(['a', 'b', 'c'], ['a', 'x', 'y', 'c'])).toMatchObject({
    left: 1,
    right: 2,
    local: '2 · b',
  });
  expect(sharedPhrases(['[3] A pilot in India', '[2] This pilot in India'])[0].phrase).toBe(
    'pilot in india',
  );
  expect(filterRows([['Qty'], ['4'], [''], ['N/A'], ['7']], 0, '5', true, 0, 'below')).toEqual([
    ['Qty'],
    ['4'],
  ]);
  expect(
    applyExtension(
      'Hel-\nlo. Next.',
      {
        name: 'Check',
        version: 1,
        steps: ['join split OCR words', 'match sentences with saved translations'],
      },
      '',
      'Hello.|Bonjour.',
    ),
  ).toBe('Bonjour. Next.');
});
