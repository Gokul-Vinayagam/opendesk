import { it, expect } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import { blankBody, defaultSetup } from '../src/features/writer/model';
import { docxExport } from '../src/features/writer/docxExport';
import { footerInfo } from '../src/features/writer/docxSetup';
import { fillFields } from '../src/features/writer/desk/merge';
import { blankBook } from '../src/features/sheets/model';
import { calculate } from '../src/features/sheets/formulas';
import { buildPivot } from '../src/features/sheets/pivot';
import { deck, item, readDeck } from '../src/features/slides/model';
import { pptxExport } from '../src/features/slides/pptxExport';
import { fromPptx } from '../src/features/slides/import';
import { embeddedWidth } from '../src/features/pdf/replacementFont';
import { openBackup, protectBackup } from '../src/lib/protectedBackup';
import { exportLibrary, unpackLibrary, restoreLibrary } from '../src/lib/backup';
import { groups, revise } from '../src/features/collections/library';
import { createTextFile, putFile, putSetting } from '../src/lib/storage';
import { applySuggestions, suggestions } from '../src/features/workbench/proofLines';
import { changesSince } from '../src/features/workbench/deviceUpdate';
import { evidence } from '../src/features/workbench/evidence';
import { saveGrid } from '../src/features/workbench/sharedGrid';
import { fromLocalTemplate } from '../src/features/workbench/templateFile';
import { readNative } from '../src/features/sheets/validate';

it('retains dynamic page counts through the exported DOCX footer', async () => {
  const out = await docxExport({
    version: 1,
    id: 'x',
    name: 'T',
    body: blankBody(),
    setup: { ...defaultSetup, footer: 'Trial', totalPages: true },
  });
  const files = unzipSync(new Uint8Array(await out.arrayBuffer()));
  expect(footerInfo(strFromU8(files['word/footer1.xml']))).toEqual({
    text: 'Trial',
    numbers: true,
    totalPages: true,
  });
});
it('fills split fields once and preserves surrounding styles', () => {
  const doc = fillFields(
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Hi {{Na' },
        { type: 'text', marks: [{ type: 'bold' }], text: 'me}}!' },
      ],
    },
    new Map([['Name', '{{literal}}']]),
  );
  expect(doc.content?.map((n) => n.text).join('')).toBe('Hi {{literal}}!');
  expect(doc.content?.at(-1)?.marks).toEqual([{ type: 'bold' }]);
});
it('combines mask expressions and filters before pivot totals', () => {
  const b = blankBook(),
    s = b.sheets[0];
  s.cells = {
    A1: { input: 'Region' },
    B1: { input: 'Sales' },
    A2: { input: 'East' },
    B2: { input: '4' },
    A3: { input: 'East' },
    B3: { input: '7' },
    A4: { input: 'West' },
    B4: { input: '5' },
    G1: { input: '5' },
    D1: { input: '=FILTER(A2:B4,(A2:A4="East")*(B2:B4>=G1),"Empty")' },
    D4: { input: '=FILTER(B2:B4,(A2:A4="West")+(B2:B4<G1))' },
  };
  const results = calculate(b);
  expect(results[s.id]).toMatchObject({ D1: 'East', E1: 7, D4: 4, D5: 5 });
  const out = buildPivot(
    b,
    {
      source: s.id,
      range: 'A1:B4',
      row: 0,
      value: 1,
      metric: 'sum',
      totals: true,
      order: 'source',
      filtered: false,
      share: 'value',
      where: [{ column: 'B', op: 'at least', query: '5' }],
    },
    results,
  );
  expect(out.cells.B4.input).toBe('12');
});
it('reopens mixed typeface and decorations from PPTX', async () => {
  const d = deck();
  d.slides[0].items = [
    {
      ...item(),
      text: 'Budget plan',
      runs: [
        { text: 'Budget ', face: 'Verdana', underline: true },
        { text: 'plan', face: 'Arial', strike: true },
      ],
    },
  ];
  const copy = fromPptx(unzipSync(new Uint8Array(await pptxExport(d))), 'review.pptx');
  const r = copy.slides[0].items[0].runs;
  expect(r?.[0]).toMatchObject({ face: 'Verdana', underline: true });
  expect(r?.at(-1)).toMatchObject({ face: 'Arial', strike: true });
});
it('limits embedded PDF replacements to observed codes with measured widths', async () => {
  const { context: c } = await PDFDocument.create();
  const dict = c.obj({
    Subtype: 'TrueType',
    Encoding: 'WinAnsiEncoding',
    FirstChar: 65,
    LastChar: 66,
    Widths: [500, 600],
    FontDescriptor: { Flags: 32, FontFile2: c.register(c.flateStream('fixture')) },
  });
  expect(embeddedWidth(dict, 'AB', 'BA')).toBe(1100);
  expect(() => embeddedWidth(dict, 'A', 'B')).toThrow();
});
it('requires matching credentials for protected form answers', async () => {
  const data = '{"version":1,"fields":[]}',
    pw = 'a long passphrase';
  const file = await protectBackup(new Blob([data]), pw, 'ODF1');
  await expect(openBackup(file, 'incorrect phrase', 'ODF1')).rejects.toThrow();
  expect(await (await openBackup(file, pw, 'ODF1')).text()).toBe(data);
});
it('recovers collections without duplicating them or inventing dangling references', async () => {
  const f = createTextFile('A.txt');
  await putFile(f);
  await revise({ action: 'new', name: 'Test', ids: [f.id, 'missing'] });
  const files = await unpackLibrary(await exportLibrary());
  await putSetting('collections-v1', '[]');
  await restoreLibrary(files);
  await restoreLibrary(files);
  expect(await groups()).toMatchObject([{ name: 'Test', ids: [f.id] }]);
});
it('keeps formulas literal in shared grids and gives copies new identities', async () => {
  const rows = [
    ['Team', 'Notes'],
    ['Blue', '=1+2'],
  ];
  const book = await saveGrid(rows, false);
  const copy = await fromLocalTemplate(book.id, 'My budget');
  const b = readNative(await copy.blob.text());
  expect(b.id).not.toBe(book.id);
  expect(b.sheets[0].cells.B2.input).toBe("'=1+2");
  const slides = readDeck(await (await saveGrid(rows, true)).blob.text());
  expect(slides.slides[1].items[1].text).toBe('=1+2');
});
it('applies only selected proofing changes and identifies source figures', () => {
  const src = 'They was early.\r\nWe has time.';
  expect(applySuggestions(src, suggestions(src), new Set([0]))).toBe(
    'They were early.\r\nWe has time.',
  );
  expect(evidence('Budget set at ₹400 on 2026-01-24.', 'budget')).toContain('₹400  [1]');
});
it('distinguishes device changes, conflicts and safe workspace updates', () => {
  expect(changesSince('a', 'b', 'c')).toBe('Both copies changed');
  expect(changesSince('a', 'b', 'a')).toBe('Device changed');
  expect(changesSince('a', 'a', 'b')).toBe('Workspace changed');
});
import { uncertain, correctMatch } from '../src/features/ocr/reviewLines';
import type { OcrProject } from '../src/features/ocr/types';
import { arrangeSlide } from '../src/features/slides/AutoGrid';
import { slide } from '../src/features/slides/model';
import { applyExtension } from '../src/features/workbench/extensions';
it('uses weak word scores, preserves corrected lines and keeps OCR coordinates', () => {
  const box = { x0: 1, y0: 2, x1: 51, y1: 17 };
  const project: OcrProject = {
    id: 'x',
    version: 1,
    name: 'scan',
    languages: ['eng'],
    pages: [1, 2, 3].map((number) => ({
      id: String(number),
      number,
      name: 'scan',
      source: 'x',
      selected: true,
      settings: {
        rotation: 0,
        contrast: 1,
        threshold: 0,
        denoise: false,
        deskew: false,
        orientation: false,
      },
      lines: [
        {
          text: number === 3 ? 'Edited' : 'T0tal',
          original: 'T0tal',
          confidence: 88,
          box,
          words: [{ text: 'T0tal', confidence: 20 - number, box }],
          block: 0,
          paragraph: 0,
        },
      ],
    })),
  };
  const matches = uncertain(project, 50);
  expect(matches.map((m) => m.page)).toEqual([2, 1]);
  const out = correctMatch(project, matches[0], 'Total', true);
  expect(out.pages.map((p) => p.lines?.[0].text)).toEqual(['Total', 'Total', 'Edited']);
  expect(out.pages[0].lines?.[0].box).toEqual(box);
  expect(() => correctMatch(out, matches[0], 'New', false)).toThrow();
});
it('fits rotated objects and rejects a partial arrangement', () => {
  const s = { ...slide(), items: [{ ...item(), rotation: 45 }, item()] };
  const a = arrangeSlide(s, 2, true).items[0];
  expect(a.rotation).toBe(45);
  expect((a.width + a.height) * Math.SQRT1_2).toBeLessThanOrEqual(580.001);
  s.items[0].width = 1200;
  s.items[0].height = 10;
  expect(arrangeSlide(s, 2, true)).toBe(s);
});
it('combines extraction and deduplication in local recipes', () => {
  expect(
    applyExtension('INR 300, USD 42.50 and INR 300', {
      version: 1,
      name: 'Amounts',
      steps: ['extract amounts', 'unique lines'],
    }),
  ).toBe('INR 300\nUSD 42.50');
});
