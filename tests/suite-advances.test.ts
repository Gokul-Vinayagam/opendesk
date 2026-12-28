import { it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { getFile, putFile, createTextFile, removeFile } from '../src/lib/storage';
import { trash, restore, forget, snapshots } from '../src/lib/recovery';
import { docxSetup } from '../src/features/writer/docxSetup';
import { paragraphText } from '../src/features/converter/pptx';
import { xmlDocument } from '../src/features/converter/xml';
import { blankBook } from '../src/features/sheets/model';
import { workbook } from '../src/features/sheets/io';
import { calculate } from '../src/features/sheets/formulas';
import { arrangeSlide } from '../src/features/slides/AutoGrid';
import { slide, item } from '../src/features/slides/model';
import { detectRows } from '../src/features/ocr/table';
import { fillFields, readFields } from '../src/features/pdf/formFields';
import { replaceContent } from '../src/features/pdf/replaceContent';
import { proof } from '../src/features/workbench/language';
import { applyExtension } from '../src/features/workbench/extensions';
it('restores a removed file and rolls back previous edits without losing the latest version', async () => {
  const f = { ...createTextFile(), blob: new Blob(['one']), size: 3 };
  await putFile(f);
  await putFile({ ...f, blob: new Blob(['two']) });
  const deleted = await trash(f.id);
  expect(await getFile(f.id)).toBeUndefined();
  const history = async () => (await snapshots()).filter((x) => x.id === f.id && !x.bin);
  const old = (await history())[0];
  await expect(restore(old.key)).rejects.toThrow('Restore');
  await restore(deleted!.key);
  expect(await (await getFile(f.id))!.blob.text()).toBe('two');
  await restore(old.key);
  expect(await (await getFile(f.id))!.blob.text()).toBe('one');
  await restore((await history())[0].key);
  expect(await (await getFile(f.id))!.blob.text()).toBe('two');
  await forget((await trash(f.id))!.key);
  expect(await history()).toHaveLength(0);
  await removeFile(f.id);
});
it('calculates spill ranges first and writes calculated values into worksheet exports', () => {
  const book = blankBook(),
    s = book.sheets[0];
  for (const [key, input] of Object.entries({
    H1: '=B2+1',
    A1: '=SEQUENCE(3,2,4,-1)',
    C1: '=SORT(A1:B3,2,1)',
    E1: '=UNIQUE(A1:A3)',
    F1: '=FILTER(A1:B3,B1:B3>0)',
    I1: '=TRANSPOSE(A1:B3)',
  }))
    s.cells[key] = { input };
  const results = calculate(book);
  expect(results[s.id]).toMatchObject({ H1: 2, B2: 1, C1: 0, D1: -1, E2: 2, F2: 2, G2: 1, K2: -1 });
  expect(workbook(book, results).Sheets[s.name].K2.v).toBe(-1);
  expect(s.cells.B2).toBeUndefined();
});
it('prevents partial spills, overwrites and oversized calculations', () => {
  const b = blankBook(),
    s = b.sheets[0];
  s.cells = {
    A1: { input: '=SEQUENCE(10,2)' },
    B10: { input: 'keep' },
    D1: { input: '=SEQUENCE(50000,1000)' },
  };
  expect(calculate(b)[s.id]).toEqual({ A1: '#SPILL!', B10: 'keep', D1: '#LIMIT!' });
});
it('imports supported DOCX paper and bounded margins', () => {
  const xml =
    '<w:document xmlns:w="urn:w"><w:sectPr><w:pgSz w:w="15840" w:h="12240"/><w:pgMar w:top="720" w:left="1440" w:right="0"/></w:sectPr></w:document>';
  expect(docxSetup(xml)).toMatchObject({
    size: 'Letter',
    landscape: true,
    design: { top: 12.7, left: 25.4 },
  });
});
it('keeps slide bullets, explicit line breaks and balanced grid layouts', () => {
  const doc = xmlDocument(
    '<p><pPr lvl="1"><buChar char="•"/></pPr><r><t>Scope</t></r><br/><r><t>Cost</t></r></p>',
  );
  expect(paragraphText(doc.documentElement)).toBe('  • Scope\nCost');
  const arranged = arrangeSlide({ ...slide(), items: [item(), item(), item('image')] }, 2);
  expect(arranged.items[2].x + arranged.items[2].width / 2).toBeCloseTo(640);
  expect(arranged.items[1].x).toBeGreaterThan(arranged.items[0].x + arranged.items[0].width);
});
it('keeps missing interior columns when reviewing scanned rows', () => {
  const words = [5, 87].map((x) => ({
    box: { x0: x, x1: x + 4, y0: 2, y1: 12 },
    text: String(x),
    confidence: 94,
  }));
  const line = { ...words[0], original: '5 87', text: '5 87', words, paragraph: 0, block: 0 };
  expect(detectRows([line], 1.6, [25, 70])).toEqual([['5', '', '87']]);
  expect(() => detectRows([line], 1.6, [65, 45])).toThrow();
});
it('exports multiple PDF list selections and reports required fields', async () => {
  const doc = await PDFDocument.create(),
    page = doc.addPage(),
    list = doc.getForm().createOptionList('Tracks');
  list.addOptions(['A', 'B', 'C']);
  list.enableMultiselect();
  list.enableRequired();
  list.addToPage(page);
  fillFields(doc, [{ name: 'Tracks', value: ['A', 'C'] }]);
  expect(readFields(await PDFDocument.load(await doc.save()))[0]).toMatchObject({
    required: true,
    multi: true,
    value: ['A', 'C'],
  });
  expect(() => fillFields(doc, [{ name: 'Tracks', value: ['D'] }])).toThrow();
});
it('replaces Latin WinAnsi text and reopens the edited document', async () => {
  const doc = await PDFDocument.create();
  doc.addPage().drawText('Café Paris');
  const bytes = await replaceContent((await doc.save()).slice().buffer as ArrayBuffer, {
    kind: 'text',
    page: 0,
    find: 'Café Paris',
    text: 'Café',
  });
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
});
it('proofreads English locally and applies only listed transformations', () => {
  expect(proof('They is the the team .')).toBe('They are the team.');
  expect(
    applyExtension('1) a\n2) b', {
      version: 1,
      name: 'Test',
      steps: ['remove numbering', 'reverse lines', 'sentence case'],
    }),
  ).toBe('B\nA');
});
