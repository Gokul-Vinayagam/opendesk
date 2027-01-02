import { it, expect } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { cleanRows, defaults } from '../src/features/workbench/cleanRows';
import { applyExtension } from '../src/features/workbench/extensions';
import { lineChanges, mergedLines } from '../src/features/workbench/lineChanges';
import { docxSetup } from '../src/features/writer/docxSetup';
import { docxExport } from '../src/features/writer/docxExport';
import { paragraph, defaultSetup } from '../src/features/writer/model';
import { readRunning } from '../src/features/writer/runningParts';
import { sectionImport } from '../src/features/writer/sectionImport';
import { deck, item } from '../src/features/slides/model';
import { fromPptx } from '../src/features/slides/import';
import { pptxExport } from '../src/features/slides/pptxExport';
import { contentLines } from '../src/features/pdf/contentLines';
import { replaceContent } from '../src/features/pdf/replaceContent';
import { PDFDocument, PDFName, StandardFonts, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import { blankBook } from '../src/features/sheets/model';
import { calculate } from '../src/features/sheets/formulas';
import { buildPivot } from '../src/features/sheets/pivot';
import { exportBook, importBook } from '../src/features/sheets/io';
it('cleans a multi-page table without changing its source or filling across gaps', () => {
  const rows = [
    ['City', 'Value'],
    ['Name', 'USD'],
    [' NY ', '10'],
    ['', '15'],
    ['city', 'Value'],
    ['Name', 'USD'],
    ['', '20'],
    [''],
    ['NY', '10'],
    [' A  B '],
  ];
  const result = cleanRows(rows, 2, {
    ...defaults,
    fill: true,
    trim: true,
    spaces: true,
    empty: true,
    pad: true,
    repeated: true,
    duplicates: true,
    find: 'NY',
    value: 'New York',
  });
  expect(result.output).toEqual([
    ...rows.slice(0, 2),
    ['New York', '10'],
    ['New York', '15'],
    ['', '20'],
    ['A B', ''],
  ]);
  expect(result.removed).toBe(4);
  expect(rows[2][0]).toBe(' NY ');
  expect(result.changes.map((c) => c.index)).toEqual([2, 3, 4, 5, 7, 8, 9]);
});
it('preserves partial repeats and literal replacement text, and limits expansion', () => {
  const rows = [['id'], ['piece'], ['id'], ['x.x']];
  const edit = { ...defaults, repeated: true, whole: false, find: '.', value: '$&' };
  expect(cleanRows(rows, 2, edit).output.at(-1)).toEqual(['x$&x']);
  expect(cleanRows(rows, 2, edit).output.length).toBe(4);
  expect(() => cleanRows([['.'.repeat(3000)]], 0, { ...edit, value: 'x'.repeat(300) })).toThrow(
    /Shorten/,
  );
});
it('runs the same TSV cleanup in an extension', () => {
  expect(
    applyExtension('A\tB\nA\tB\nC  D', {
      version: 1,
      name: 'table',
      steps: ['remove repeated TSV headings', 'pad short TSV rows', 'collapse repeated TSV spaces'],
    }),
  ).toBe('A\tB\nC D\t');
});
it('independently selects a deletion and an addition around an unchanged anchor', () => {
  const local = ['One', 'Two', 'anchor', '3'],
    device = ['One', 'anchor', '3', 'Four'];
  const changes = lineChanges(local, device);
  expect(changes).toHaveLength(2);
  expect(mergedLines(local, changes, new Set([0]))).toBe('One\nanchor\n3');
  expect(mergedLines(local, changes, new Set([1]))).toBe('One\nTwo\nanchor\n3\nFour');
});
it('reconstructs either source with blank and repeated lines in changing order', () => {
  for (let i = 0; i < 150; i++) {
    const lines = (n: number) =>
      Array.from(
        { length: n % 17 },
        (_, j) => ['', 'α', 'β', 'A', 'B', 'A', 'C', '99'][(j * n + n) % 8],
      );
    const left = lines(i),
      right = lines(i + 13),
      blocks = lineChanges(left, right);
    expect(mergedLines(left, blocks, new Set())).toBe(left.join('\n'));
    expect(mergedLines(left, blocks, new Set(blocks.keys()))).toBe(right.join('\n'));
  }
});
it('restores a matching DOCX next-page section and its running text only when paragraphs align', async () => {
  const setup = {
    ...defaultSetup,
    header: 'Sales',
    footer: 'Confidential',
    design: { left: 22, top: 15 },
  };
  const body = {
    type: 'doc',
    content: [paragraph('North'), { type: 'sectionBreak' }, paragraph('South')],
  };
  const bytes = await docxExport({ name: 'Area', version: 1, id: 'id', setup, body });
  const zip = unzipSync(new Uint8Array(await bytes.arrayBuffer()));
  const source = strFromU8(zip['word/document.xml']);
  const common = docxSetup(source)!;
  expect(common?.design?.left).toBe(22);
  readRunning(
    common,
    source,
    strFromU8(zip['word/_rels/document.xml.rels']),
    Object.fromEntries(
      Object.entries(zip)
        .filter(([k]) => /word\/(header|footer|settings)/.test(k))
        .map(([k, v]) => [k, strFromU8(v)]),
    ),
  );
  expect(common.header).toBe('Sales');
  expect(
    sectionImport(source, { type: 'doc', content: [paragraph('North'), paragraph('South')] }),
  ).toEqual(body);
  expect(sectionImport(source, { type: 'doc', content: [paragraph('Missing')] })).toBeUndefined();
  expect(
    docxSetup('<doc><sectPr><pgSz w="100"/></sectPr><sectPr><pgSz w="200"/></sectPr></doc>'),
  ).toBeUndefined();
});
it('preserves 4:3 and portrait page coordinates and refuses to cut off new objects', async () => {
  for (const [width, height] of [
    [10, 7.5],
    [6, 10.6666667],
    [8, 8],
  ]) {
    const d = deck();
    d.widthInches = width;
    d.heightInches = height;
    d.restoreFrame = true;
    d.slides[0].items = [{ ...item(), text: 'Hello', x: 520, y: 210, width: 240, height: 140 }];
    const ppt = await pptxExport(d);
    const again = fromPptx(unzipSync(new Uint8Array(ppt)), 'check.pptx');
    expect(again.widthInches).toBeCloseTo(width);
    expect(again.heightInches).toBeCloseTo(height);
    expect(again.restoreFrame).toBe(true);
    expect(again.slides[0].items[0].x).toBeCloseTo(520, 1);
    again.slides[0].items[0].x = 0;
    await expect(pptxExport(again)).rejects.toThrow(/outside/);
    again.restoreFrame = false;
    await expect(pptxExport(again)).resolves.toBeDefined();
  }
});
it('replaces double-quoted text inside a marked span while keeping spacing and advance', async () => {
  const d = await PDFDocument.create(),
    p = d.addPage(),
    font = await d.embedFont(StandardFonts.Helvetica);
  p.node.setFontDictionary(PDFName.of('F'), font.ref);
  p.node.set(
    PDFName.of('Contents'),
    d.context.register(
      d.context.flateStream(
        '/P<</MCID 17>>BDC /Span BMC BT /F 12 Tf 40 400 Td 15 TL 2 .5 (Wide) " ET EMC EMC',
      ),
    ),
  );
  const bytes = await replaceContent((await d.save()).slice().buffer, {
    kind: 'text',
    page: 0,
    find: 'Wide',
    text: 'Slim',
  });
  const pdf = await PDFDocument.load(bytes),
    obj = pdf.getPage(0).node.Contents()!;
  const raw = pdf.context.lookup('asArray' in obj ? obj.asArray()[0] : obj);
  if (!(raw instanceof PDFRawStream)) throw Error();
  const text = new TextDecoder().decode(decodePDFRawStream(raw).decode());
  expect(text).toContain('2 Tw\n.5 Tc\nT*\n<536C696D> Tj');
  expect(text).toContain('/P << /MCID 17 >> BDC\n/Span BMC');
  expect(text).toContain('ET\nEMC\nEMC');
  for (const cmd of ['/Span BMC', 'EMC', '/Span /P BDC EMC', '1 (text) "'])
    expect(() => contentLines(cmd)).toThrow();
});
it('exports numeric pivot axes with typed shared items and restores the pivot link', async () => {
  const b = blankBook(),
    s = b.sheets[0];
  for (const [r, values] of [
    ['Year', 'Quarter', 'Sales'],
    ['2025', '1', '15'],
    ['2026', '2', '20'],
    ['2026', '1', '10'],
  ].entries())
    values.forEach((input, i) => (s.cells['ABC'[i] + (r + 1)] = { input }));
  const spec = {
    source: s.id,
    range: 'A1:C4',
    row: 0,
    column: 1,
    value: 2,
    metric: 'sum' as const,
    order: 'label' as const,
    share: 'value' as const,
    totals: true,
    filtered: false,
  };
  b.sheets.push(buildPivot(b, spec, calculate(b)));
  const bytes = await exportBook(b, calculate(b), 'xlsx', false, false, true)[0].blob.arrayBuffer();
  const zip = unzipSync(new Uint8Array(bytes));
  expect(strFromU8(zip['xl/pivotCache/pivotCacheDefinition2.xml'])).toContain(
    'minValue="2025" maxValue="2026" count="2"><n v="2025"/>',
  );
  expect(importBook(bytes, 'table.xlsx').sheets[1].pivot).toMatchObject({ column: 1, row: 0 });
  s.cells.A2.input = 'Year';
  b.sheets[1] = buildPivot(b, spec, calculate(b));
  const mixed = await exportBook(b, calculate(b), 'xlsx', false, false, true)[0].blob.arrayBuffer();
  const cache = strFromU8(
    unzipSync(new Uint8Array(mixed))['xl/pivotCache/pivotCacheDefinition2.xml'],
  );
  expect(cache).toContain('containsMixedTypes="1"');
  expect(cache).toContain('<s v="Year"/><n v="2026"/>');
  expect(importBook(mixed, 'table.xlsx').sheets[1].pivot).toMatchObject({ row: 0, column: 1 });
});
