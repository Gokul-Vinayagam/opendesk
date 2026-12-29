import { it, expect, vi } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { PDFDocument, PDFName, PDFRawStream, StandardFonts, decodePDFRawStream } from 'pdf-lib';
import { blankBody, defaultSetup } from '../src/features/writer/model';
import { docxExport } from '../src/features/writer/docxExport';
import { docxSetup } from '../src/features/writer/docxSetup';
import { readRunning } from '../src/features/writer/runningParts';
import { blankBook } from '../src/features/sheets/model';
import { calculate } from '../src/features/sheets/formulas';
import { buildPivot } from '../src/features/sheets/pivot';
import { deck, item } from '../src/features/slides/model';
import { pptxExport } from '../src/features/slides/pptxExport';
import { fromPptx } from '../src/features/slides/import';
import { paintText } from '../src/features/slides/selectionStyle';
import { answersFromRow } from '../src/features/pdf/formData';
import { replaceContent } from '../src/features/pdf/replaceContent';
import { inferCuts } from '../src/features/ocr/boundaries';
import { gridBook } from '../src/features/workbench/sharedGrid';
import { analyze } from '../src/features/workbench/analysis';
import { translateParts } from '../src/features/workbench/segments';
import { exportLibrary, unpackLibrary, restoreLibrary } from '../src/lib/backup';
import { createTextFile, putFile, putSetting, getSetting } from '../src/lib/storage';
import { validateProfile } from '../src/lib/profileBackup';
it('identifies title and body headers and footers through DOCX relationships', async () => {
  const setup = {
    ...defaultSetup,
    header: 'Main',
    footer: 'Public',
    totalPages: true,
    even: { header: 'Internal', footer: 'Draft', numbers: true },
    first: { header: 'Report', footer: 'Title', numbers: false },
  };
  const blob = await docxExport({ id: 'x', version: 1, name: 'Demo', setup, body: blankBody() });
  const zip = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const source = strFromU8(zip['word/document.xml']);
  const out = docxSetup(source)!;
  readRunning(
    out,
    source,
    strFromU8(zip['word/_rels/document.xml.rels']),
    Object.fromEntries(
      Object.entries(zip)
        .filter(([key]) => /word\/(settings|(header|footer)\d)/.test(key))
        .map(([k, v]) => [k, strFromU8(v)]),
    ),
  );
  expect(out).toMatchObject({
    header: 'Main',
    footer: 'Public',
    numbers: true,
    totalPages: true,
    first: setup.first,
    even: setup.even,
  });
});
it('calculates array arithmetic, horizontal masks, column sorting and referenced sizes', () => {
  const b = blankBook(),
    s = b.sheets[0];
  s.cells = {
    A1: { input: '3' },
    B1: { input: '1' },
    C1: { input: '4' },
    A2: { input: '5' },
    B2: { input: '2' },
    C2: { input: '9' },
    E1: { input: '=FILTER(A1:C2*2+1,A1:C1>2)' },
    E4: { input: '=SORT(A1:C2,1,1,TRUE)' },
    I1: { input: '=SEQUENCE(A1,1,10,2)' },
    I5: { input: '=SORT(A1:A2*B1:B2,1,-1)' },
  };
  expect(calculate(b)[s.id]).toMatchObject({
    E1: 7,
    F1: 9,
    E2: 11,
    F2: 19,
    E4: 1,
    F4: 3,
    G4: 4,
    E5: 2,
    I3: 14,
    I5: 10,
    I6: 3,
  });
});
it('retains subgroup aggregates without double counting the grand total', () => {
  const b = blankBook(),
    s = b.sheets[0];
  s.cells = {
    A1: { input: 'Team' },
    B1: { input: 'Sales' },
    C1: { input: 'Rep' },
    A2: { input: 'A' },
    A3: { input: 'A' },
    B2: { input: '5' },
    B3: { input: '8' },
    C2: { input: 'One' },
    C3: { input: 'Two' },
  };
  const out = buildPivot(
    b,
    {
      source: s.id,
      range: 'A1:C3',
      row: 0,
      detail: 2,
      value: 1,
      metric: 'sum',
      totals: true,
      order: 'source',
      filtered: false,
      share: 'value',
    },
    calculate(b),
  );
  expect(['B2', 'B3', 'B4', 'B5'].map((k) => out.cells[k].input)).toEqual(['13', '5', '8', '13']);
});
it('round trips a styled selection in PPTX without changing its neighbors', async () => {
  const d = deck(),
    o = { ...item(), text: 'H2O' };
  o.runs = paintText(o, 1, 2, { highlight: '#ffaa00', baseline: -25, spacing: 1.25 });
  d.slides[0].items = [o];
  const copy = fromPptx(unzipSync(new Uint8Array(await pptxExport(d))), 'test.pptx');
  expect(copy.slides[0].items[0].runs?.[1].spacing).toBe(1.25);
  expect(copy.slides[0].items[0].runs?.map((r) => [r.text, r.highlight, r.baseline])).toEqual([
    ['H', undefined, undefined],
    ['2', '#ffaa00', -25],
    ['O', undefined, undefined],
  ]);
});
it('fits a simple wider PDF run only on request and restores normal scale', async () => {
  const doc = await PDFDocument.create(),
    p = doc.addPage(),
    face = await doc.embedFont(StandardFonts.Courier);
  p.node.setFontDictionary(PDFName.of('F'), face.ref);
  p.node.set(
    PDFName.of('Contents'),
    doc.context.register(doc.context.flateStream('BT\n/F 12 Tf\n(ABCD) Tj\nET')),
  );
  const input = (await doc.save()).slice().buffer;
  const task = { kind: 'text' as const, page: 0, find: 'ABCD', text: 'ABCDE' };
  await expect(replaceContent(input, task)).rejects.toThrow(/wide/);
  const copy = await PDFDocument.load(await replaceContent(input, { ...task, fit: true }));
  const stream = copy.getPage(0).node.Contents()!;
  const raw = copy.context.lookup('asArray' in stream ? stream.asArray()[0] : stream);
  if (!(raw instanceof PDFRawStream)) throw Error('Expected a decoded content stream.');
  expect(strFromU8(decodePDFRawStream(raw).decode())).toContain('80 Tz\n<4142434445> Tj\n100 Tz');
});
it('maps a workbook row by exact PDF names and validates choices', () => {
  const fields = [
    { name: 'Choice', kind: 'dropdown' as const, options: ['A', 'B'], readOnly: false, value: [] },
    { name: 'OK', kind: 'checkbox' as const, options: [], readOnly: false, value: false },
  ];
  expect(answersFromRow(fields, { A1: 'Choice', A2: 'A', B1: 'OK', B2: 'yes' }, 2)).toEqual([
    { name: 'Choice', value: ['A'] },
    { name: 'OK', value: true },
  ]);
  expect(() => answersFromRow(fields, { A1: 'Choice', A2: 'Q' }, 2)).toThrow();
});
it('suggests consistent OCR whitespace boundaries across two scan sizes', () => {
  const pages = [1, 2].map((scale) => ({
    width: 1000 * scale,
    lines: [100, 600].map((x) => ({
      text: 'X',
      original: 'X',
      confidence: 90,
      words: [],
      block: 0,
      paragraph: 0,
      box: { x0: x * scale, x1: (x + 100) * scale, y0: 0, y1: 20 * scale },
    })),
  }));
  expect(inferCuts(pages, 1.6)).toEqual([40]);
});
it('keeps shared formulas literal until preview is explicitly requested', async () => {
  const rows = [['2', '=A1*4']];
  const b = await gridBook(rows, true);
  expect(calculate(b)[b.sheets[0].id].B1).toBe(8);
  expect((await gridBook(rows, false)).sheets[0].cells.B1.input).toBe("'=A1*4");
});
it('filters dated results by phrase and exclusion, including multilingual action cues', () => {
  const r = analyze(
    'Annual plan draft. Annual plan approved. Plan annual. काम करें।',
    '"annual plan" -draft',
  );
  expect(r.results).toBe('[2] Annual plan approved.');
  expect(r.actions).toContain('करें');
});
it('retains whitespace and reuses translations, aborting before another request', async () => {
  const c = new AbortController(),
    fn = vi.fn(async (s: string) => s.toUpperCase());
  expect(await translateParts(' hello \r\nhello\tWorld', c.signal, fn, () => {})).toBe(
    ' HELLO \r\nHELLO\tWORLD',
  );
  expect(fn).toHaveBeenCalledTimes(2);
  c.abort();
  await expect(translateParts('test', c.signal, fn, () => {})).rejects.toThrow();
});
it('backs settings up only by request and leaves nonempty local categories intact', async () => {
  const file = createTextFile('Doc.txt');
  await putFile(file);
  const layouts = JSON.stringify([
    { name: 'Office', layout: { ids: [file.id, 'missing'], active: file.id, dual: false } },
  ]);
  await putSetting('editor-layouts-v1', layouts);
  await putSetting('office-glossary', 'one | ஒன்று | एक');
  expect((await unpackLibrary(await exportLibrary())).profile).toBeUndefined();
  const data = await unpackLibrary(await exportLibrary(true));
  await putSetting('editor-layouts-v1', '[]');
  await putSetting('office-glossary', 'two | இரண்டு | दो');
  await restoreLibrary(data, true);
  expect(await getSetting('office-glossary')).toContain('two');
  expect(JSON.parse((await getSetting('editor-layouts-v1'))!)[0].layout.ids).toEqual([file.id]);
  expect(() =>
    validateProfile({ 'workbench-extensions': '[{"name":"bad","steps":["unsafe"]}]' }, new Set()),
  ).toThrow();
});
