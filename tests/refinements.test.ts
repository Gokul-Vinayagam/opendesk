import { it, expect } from 'vitest';
import { openBackup, protectBackup } from '../src/lib/protectedBackup';
import { applyExtension, sample } from '../src/features/workbench/extensions';
import { proof } from '../src/features/workbench/language';
import { blankBook } from '../src/features/sheets/model';
import { calculate } from '../src/features/sheets/formulas';
import { aggregate, groupKey } from '../src/features/sheets/pivotMetrics';
import { exportBook, importBook } from '../src/features/sheets/io';
import { templateBook } from '../src/features/sheets/templates';
import { continuous } from '../src/features/ocr/continuous';
import { docxSetup, footerInfo } from '../src/features/writer/docxSetup';
import { orderPages } from '../src/features/writer/printOrder';
import { patchItem } from '../src/features/slides/editRuns';
import { deck, item } from '../src/features/slides/model';
import { sequence } from '../src/features/slides/sequenceTools';
import { pptxExport } from '../src/features/slides/pptxExport';
import { fromPptx } from '../src/features/slides/import';
import { unzipSync } from 'fflate';
import { selectChanges } from '../src/features/slides/selection';
import { PDFDocument, PDFName, PDFDict, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import { readFile } from 'node:fs/promises';
import { replaceContent } from '../src/features/pdf/replaceContent';

it('opens protected backups with the passphrase and detects changed data before restore', async () => {
  const blob = new Blob(['ODB1' + 'project'.repeat(4)]),
    secret = 'correct test passphrase';
  const archive = await protectBackup(blob, secret);
  expect(await (await openBackup(archive, secret)).text()).toEqual(await blob.text());
  await expect(openBackup(archive, 'wrong password')).rejects.toThrow(/damaged/);
  await expect(openBackup(new Blob([archive, 'x']), secret)).rejects.toThrow(/damaged/);
  expect(await openBackup(blob, '')).toBe(blob);
});
it('round trips nested sort keys, typed text splits and wrapped values through Excel', async () => {
  const b = blankBook(),
    s = b.sheets[0];
  s.cells = {
    A1: { input: '=TEXTSPLIT("a,5;b,1;c,9",",",";")' },
    D1: { input: '=SORTBY(A1#,CHOOSECOLS(A1#,2),-1)' },
    G1: { input: '=WRAPROWS(SEQUENCE(5),3,0)' },
    K1: { input: '=WRAPCOLS(SEQUENCE(5),3,0)' },
    N1: { input: '=UNIQUE(TEXTSPLIT("a;b;b;c",,";"),FALSE,TRUE)' },
  };
  const res = calculate(b),
    expected = { A2: 'b', D1: 'c', D2: 'a', I2: 0, L1: 4, L3: 0, N1: 'a', N2: 'c' };
  expect(res[s.id]).toMatchObject(expected);
  const [out] = exportBook(b, res, 'xlsx');
  const copy = importBook(await out.blob.arrayBuffer(), 'again.xlsx');
  expect(calculate(copy)[copy.sheets[0].id]).toMatchObject(expected);
});
it('groups dates around New Year and calculates distribution statistics', () => {
  expect(groupKey('2026-01-01', 'week')).toBe('2025-12-29');
  expect(groupKey('2026-07-01', 'half-year')).toBe('2026 H2');
  expect(aggregate([2, 4, 2, 4], 'mode')).toBe(2);
  expect(aggregate([2, 4], 'population variance')).toBe(1);
  expect(aggregate([2, 4], 'mean absolute deviation')).toBe(1);
  const b = templateBook('Event break-even');
  expect(calculate(b)[b.sheets[0].id]).toMatchObject({ F2: 21, G2: 140 });
});
it('preserves surrounding formatting during editing and PPTX export', async () => {
  const b = deck(),
    s = b.slides[0];
  const first = {
    ...item(),
    text: '🌱 South team',
    runs: [
      { text: '🌱 South', bold: true },
      { text: ' team', italic: true },
    ],
  };
  const edited = patchItem(first, { text: '🌱 North team' });
  expect(edited.runs).toEqual([
    { text: '🌱 North', bold: true },
    { text: ' team', italic: true },
  ]);
  expect(first.runs[0].text).toBe('🌱 South');
  s.items = [edited];
  const out = fromPptx(unzipSync(new Uint8Array(await pptxExport(b))), 'work.pptx');
  expect(out.slides[0].items[0].runs?.[1].italic).toBe(true);
  expect(
    sequence(
      {
        ...s,
        items: [
          { ...item(), x: 500 },
          { ...item(), x: 50 },
        ],
      },
      'horizontal',
    ).items[1].animation?.order,
  ).toBe(0);
});
it('preserves original unsaved changes when excluding an Office replacement', () => {
  const next = new Map([
      [
        0,
        new Map([
          [1, 'new'],
          [2, 'new'],
        ]),
      ],
    ]),
    original = new Map([[0, new Map([[1, 'draft']])]]);
  const picked = selectChanges(
    {
      next,
      original,
      count: 2,
      hits: [1, 2].map((index) => ({
        index,
        section: 0,
        before: 'draft',
        after: 'new',
        label: 'A',
        count: 1,
        offset: 0,
      })),
    },
    new Set([0]),
  );
  expect([...picked.get(0)!.values()]).toEqual(['draft', 'new']);
  expect(next.get(0)!.get(1)).toBe('new');
});
it('recognizes Word layout, strips cached page field results and reverses print sides', () => {
  expect(
    docxSetup('<doc><sectPr><cols num="2"/><bidi/><pgBorders/></sectPr></doc>')?.design,
  ).toMatchObject({ columns: 2, direction: 'rtl', border: true });
  expect(
    footerInfo(
      '<root><p><r><t>Trial</t></r><fldSimple instr="PAGE"><r><t>123</t></r></fldSimple></p></root>',
    ),
  ).toEqual({ text: 'Trial', numbers: true });
  expect(orderPages([1, 2, 4, 5, 6], 'even', true)).toEqual([6, 4, 2]);
});
it('combines OCR pages with normalized repeated headers and source tracking', () => {
  const line = (text: string, y: number) => ({
    text,
    original: text,
    paragraph: 0,
    block: 0,
    confidence: 97,
    words: [],
    box: { x0: 0, x1: 8, y0: y, y1: y + 10 },
  });
  const pages = [1, 2].map((number) => ({
    number,
    width: 100,
    lines: [line('Team', 0), line('T' + number, 30)],
  }));
  expect(continuous(pages, 1.6, [50], true, true)).toBe('1\tTeam\t\n1\tT1\t\n2\tT2\t');
  expect(() =>
    continuous([...pages, { number: 3, width: 100, lines: [] }], 1.6, [], true, true),
  ).toThrow(/page 3/);
});
it('separates two draws of the same PDF image on one page', async () => {
  const doc = await PDFDocument.create(),
    page = doc.addPage(),
    img = await doc.embedPng(new Uint8Array(await readFile('public/icon-192.png')));
  const key = PDFName.of('Logo');
  page.node.setXObject(key, img.ref);
  const ref = doc.context.register(doc.context.flateStream('/Logo Do\n/Logo Do'));
  page.node.set(PDFName.of('Contents'), ref);
  const data = await replaceContent((await doc.save()).slice().buffer as ArrayBuffer, {
    kind: 'image',
    ordinal: 2,
    page: 0,
    image: 'data:image/png;base64,' + (await readFile('public/icon-512.png')).toString('base64'),
  });
  const copy = await PDFDocument.load(data),
    p = copy.getPage(0);
  const objects = p.node.Resources()!.lookup(PDFName.of('XObject'), PDFDict);
  expect(objects.keys().length).toBe(2);
  const contents = p.node.Contents()!;
  const stream = copy.context.lookup('asArray' in contents ? contents.asArray()[0] : contents);
  if (!(stream instanceof PDFRawStream)) throw Error('Expected an image content stream.');
  expect(new TextDecoder().decode(decodePDFRawStream(stream).decode())).toMatch(
    /^\/Logo Do\n\/OpenDesk.+ Do$/,
  );
});
it('keeps email domains intact and safely chains structured automation', () => {
  expect(proof('They was here. Contact desk@example.com')).toBe(
    'They were here. Contact desk@example.com',
  );
  expect(
    applyExtension('a@b.co\nmail a@b.co', {
      ...sample,
      steps: ['extract emails', 'count occurrences'],
    }),
  ).toBe('2\ta@b.co');
  expect(
    applyExtension('  one \t"two"', { ...sample, steps: ['trim columns', 'TSV to quoted CSV'] }),
  ).toBe('"one","""two"""');
});
