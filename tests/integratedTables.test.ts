import { it, expect } from 'vitest';
import { readRichRtf, richRtf } from '../src/features/converter/richRtf';
import { blankBook } from '../src/features/sheets/model';
import { calculate } from '../src/features/sheets/formulas';
import { exportBook, importBook } from '../src/features/sheets/io';
import { continuous } from '../src/features/ocr/continuous';
import { formRows } from '../src/features/pdf/formRows';
import { tableInput, asTabs } from '../src/features/workbench/tableInput';
import { reviewedNotes } from '../src/features/workbench/reviewNotes';
import { applyExtension } from '../src/features/workbench/extensions';
import { deck, item } from '../src/features/slides/model';
import { fromPptx } from '../src/features/slides/import';
import { pptxExport } from '../src/features/slides/pptxExport';
import { unzipSync } from 'fflate';
import { textOperator } from '../src/features/pdf/textOperator';
import { replaceContent } from '../src/features/pdf/replaceContent';
import { PDFDocument, PDFName, PDFRawStream, decodePDFRawStream, StandardFonts } from 'pdf-lib';
it('keeps empty cells, bold text, paragraphs and adjacent body text in editable RTF tables', () => {
  const input =
    '{\\rtf1 Start\\par\\trowd\\cellx1000\\cellx2000\\intbl {\\b Name}\\cell Value\\cell\\row\\trowd\\cellx1000\\cellx2000\\intbl A\\par B\\cell\\cell\\row\\pard End\\par}';
  const { body } = readRichRtf(input);
  const table = body.content![1];
  expect(table.type).toBe('table');
  expect(table.content).toHaveLength(2);
  expect(table.content![1].content![0].content).toHaveLength(2);
  expect(readRichRtf(richRtf(body)).body).toEqual(body);
  table.content![1].content![0].attrs = { colspan: 2 };
  expect(() => richRtf(body)).toThrow(/merged/);
});
it('supports quoted matrices, arithmetic and delimiter lists after XLSX export', async () => {
  const book = blankBook(),
    s = book.sheets[0];
  s.cells = {
    A1: { input: '=TRANSPOSE({1,-2;3,4}*2)' },
    D1: { input: '=TEXTSPLIT("A,B|C.D",{",","|","."})' },
    A5: { input: '=VSTACK({"a,b","a""b"},{TRUE,FALSE})' },
  };
  const expected = {
    A1: 2,
    B1: 6,
    A2: -4,
    B2: 8,
    D1: 'A',
    E1: 'B',
    F1: 'C',
    G1: 'D',
    A5: 'a,b',
    B5: 'a"b',
    A6: true,
    B6: false,
  };
  expect(calculate(book)[s.id]).toMatchObject(expected);
  const bytes = await exportBook(book, calculate(book), 'xlsx')[0].blob.arrayBuffer();
  const reopened = importBook(bytes, 'arrays.xlsx');
  expect(calculate(reopened)[reopened.sheets[0].id]).toMatchObject(expected);
  s.cells.A1.input = '=TRANSPOSE({1,2;3})';
  expect(calculate(book)[s.id].A1).toBe('#VALUE!');
});
it('drops only matching complete OCR header groups', () => {
  const pages = ['Units', 'Units', 'Costs'].map((second, i) => ({
    number: i + 1,
    width: 100,
    lines: ['Year', second, 'R' + i].map((text, j) => ({
      text,
      original: text,
      confidence: 92,
      block: 0,
      paragraph: 0,
      words: [],
      box: { x0: 0, x1: 20, y0: j * 30, y1: j * 30 + 10 },
    })),
  }));
  expect(continuous(pages, 1.6, [], true, false, 2)).toBe('Year\nUnits\nR0\nR1\nYear\nCosts\nR2');
});
it('validates form values before generating independent copies', () => {
  const fields = [
    { name: 'ID', kind: 'text' as const, options: [], value: '', required: true, readOnly: false },
    { name: 'Active', kind: 'checkbox' as const, options: [], value: false, readOnly: false },
  ];
  expect(
    formRows(
      fields,
      [
        ['ID', 'Active'],
        ['003', 'Yes'],
      ],
      30,
    )[0],
  ).toEqual([
    { name: 'ID', value: '003' },
    { name: 'Active', value: true },
  ]);
  expect(() =>
    formRows(
      fields,
      [
        ['ID', 'Active'],
        ['', 'Yes'],
      ],
      30,
    ),
  ).toThrow(/Missing ID/);
  expect(() => formRows(fields, [['Other'], ['X']], 20)).toThrow(/Other/);
  expect(() => formRows(fields, [['ID'], ['X'], ['Y']], 40000000)).toThrow(/64 MB/);
});
it('loads UTF-8 tables and rejects malformed widths and embedded TSV delimiters', async () => {
  const signal = new AbortController().signal;
  await expect(tableInput(new Blob(['A,B\n01,test']), 'data.csv', 1, '', signal)).resolves.toEqual({
    raw: 'A,B\n01,test',
    csv: true,
  });
  await expect(tableInput(new Blob(['A,B\n01']), 'data.csv', 1, '', signal)).rejects.toThrow(
    /equal/,
  );
  expect(() => asTabs([['a\nb']])).toThrow();
});
it('limits reviewed notes to unchanged source references', () => {
  const original = [
    ['Ref', 'File', 'Index', 'Sentence', 'Note'],
    ['1', 'test', '3', 'Text', ''],
  ];
  expect(reviewedNotes(original, [original[0], [...original[1].slice(0, 4), 'OK']]).get('1')).toBe(
    'OK',
  );
  expect(() => reviewedNotes(original, [original[0], ['1', 'x', '3', 'Text', 'OK']])).toThrow();
});
it('fills down TSV labels without crossing blank separators and sorts numbered records', () => {
  const result = applyExtension('ID\tValue\nA10\t1\n\t2\nA2\t3', {
    name: 'Rows',
    version: 1,
    steps: ['fill down first TSV column', 'sort TSV records by first column'],
  });
  expect(result).toBe('ID\tValue\nA2\t3\nA10\t1\nA10\t2');
});
it('keeps physical widescreen dimensions and character spacing after a PPTX round trip', async () => {
  const d = deck();
  d.widthInches = 10;
  d.slides[0].items = [
    {
      ...item(),
      text: 'Test',
      runs: [
        { text: 'Te', spacing: 2 },
        { text: 'st', bold: true },
      ],
    },
  ];
  const copy = fromPptx(unzipSync(new Uint8Array(await pptxExport(d))), 'Test.pptx');
  expect(copy.widthInches).toBeCloseTo(10);
  expect(copy.slides[0].items[0].runs?.[0].spacing).toBeCloseTo(2);
});
it('retains PDF line advance when replacing compact single quote operators', async () => {
  expect(textOperator('[(A)(B)]TJ')).toBe('AB');
  expect(textOperator('<4142>Tj')).toBe('AB');
  const doc = await PDFDocument.create(),
    page = doc.addPage(),
    face = await doc.embedFont(StandardFonts.Helvetica);
  page.node.setFontDictionary(PDFName.of('Text'), face.ref);
  page.node.set(
    PDFName.of('Contents'),
    doc.context.register(doc.context.flateStream("BT\n/Text 12 Tf\n14 TL\n(ABCD)'\nET")),
  );
  const data = await replaceContent((await doc.save()).slice().buffer, {
    kind: 'text',
    page: 0,
    find: 'ABCD',
    text: 'IIII',
  });
  const copy = await PDFDocument.load(data),
    stream = copy.getPage(0).node.Contents()!;
  const raw = copy.context.lookup('asArray' in stream ? stream.asArray()[0] : stream);
  if (!(raw instanceof PDFRawStream)) throw Error();
  expect(new TextDecoder().decode(decodePDFRawStream(raw).decode())).toContain(
    '14 TL\nT*\n<49494949> Tj',
  );
});
import { changedNames } from '../src/features/workbench/folderFiles';
it('detects added, modified and removed folder entries independently of order', () => {
  const item = (name: string, size = 1, lastModified = 1) => ({ name, size, lastModified });
  expect(
    changedNames(
      [item('A'), item('B'), item('C'), item('D')],
      [item('C'), item('B', 2), item('A', 1, 2), item('E')],
    ),
  ).toEqual(['B', 'A', 'E', 'D']);
});
