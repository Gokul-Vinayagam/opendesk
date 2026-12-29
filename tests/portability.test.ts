import { it, expect } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import { numeral } from '../src/lib/numbering';
import { docxExport } from '../src/features/writer/docxExport';
import { docxSetup } from '../src/features/writer/docxSetup';
import { runningFooter } from '../src/features/writer/pageNumber';
import { blankBody, defaultSetup } from '../src/features/writer/model';
import { listText, textRuns } from '../src/features/converter/richText';
import { xmlDocument, descendants } from '../src/features/converter/xml';
import { blankBook, saveBook } from '../src/features/sheets/model';
import { readNative } from '../src/features/sheets/validate';
import { buildPivot } from '../src/features/sheets/pivot';
import { calculate } from '../src/features/sheets/formulas';
import { drawTransform } from '../src/features/pdf/draws';
import { prepareBatch, filledArchive } from '../src/features/pdf/formBatch';
import { readFields } from '../src/features/pdf/formFields';
import { headerSpans } from '../src/features/ocr/headerSpans';
import { exportLibrary, unpackLibrary } from '../src/lib/backup';
import { createTextFile, putFile, putSetting } from '../src/lib/storage';
import { fromLocalTemplate } from '../src/features/workbench/templateFile';
import { translateSaved } from '../src/features/workbench/memory';
import { applyExtension } from '../src/features/workbench/extensions';
import { analyze } from '../src/features/workbench/analysis';
import { pasteBlock } from '../src/features/workbench/sharedGrid';

it('keeps page format and start in Word and emits corresponding print numbering', async () => {
  const blob = await docxExport({
    name: 'Index',
    version: 1,
    id: 'index',
    body: blankBody(),
    setup: { ...defaultSetup, design: { numbering: 'lowerRoman', start: 9 } },
  });
  const xml = strFromU8(unzipSync(new Uint8Array(await blob.arrayBuffer()))['word/document.xml']);
  expect(docxSetup(xml)?.design).toMatchObject({ numbering: 'lowerRoman', start: 9 });
  expect(runningFooter('Index', true, 0, 9, 3, true, 'lowerRoman')).toBe('Index  ix / 3');
  expect(numeral(27, 'upperLetter')).toBe('AA');
});
it('numbers nested paragraph styles while preserving formatted text', () => {
  const p = descendants(
    xmlDocument(
      '<txBody><lstStyle><lvl1pPr><buAutoNum type="arabicPeriod" startAt="1"/></lvl1pPr><lvl2pPr><buAutoNum type="alphaLcParenR"/></lvl2pPr></lstStyle><p><r><rPr b="1"/><t>First</t></r></p><p><pPr lvl="1"/><r><t>Detail</t></r></p><p><r><t>Second</t></r></p><p><pPr><buNone/></pPr><r><t>Plain</t></r></p></txBody>',
    ),
    'p',
  );
  expect(listText(p)).toBe('1. First\n  a) Detail\n2. Second\nPlain');
  expect(
    textRuns(p, () => undefined)
      ?.map((v) => v.text)
      .join(''),
  ).toBe(listText(p));
});
it('computes matrix products, histogram overflow, trimmed ranges and column order', () => {
  const b = blankBook(),
    s = b.sheets[0];
  s.cells = {
    B2: { input: '1' },
    C2: { input: '2' },
    B3: { input: '3' },
    C3: { input: '4' },
    E1: { input: '=MMULT(B2:C3,MUNIT(2))' },
    H1: { input: '=FREQUENCY(B2:C3,B2:B3)' },
    J1: { input: '=TOROW(TRIMRANGE(A1:D4),0,TRUE)' },
    N1: { input: '=MMULT(B2:C3,B2:C2)' },
    Q1: { input: '=TOCOL(B2:C3/0,2)' },
  };
  expect(calculate(b)[s.id]).toMatchObject({
    E1: 1,
    F1: 2,
    E2: 3,
    F2: 4,
    H1: 1,
    H2: 2,
    H3: 1,
    J1: 1,
    K1: 3,
    L1: 2,
    M1: 4,
    N1: '#VALUE!',
    Q1: '#CALC!',
  });
});
it('keeps deep pivot child totals separate from the parent and rejects repeated levels', () => {
  const b = blankBook(),
    s = b.sheets[0];
  s.cells = {
    A1: { input: 'Team' },
    B1: { input: 'Town' },
    C1: { input: 'Owner' },
    D1: { input: 'Sales' },
    A2: { input: 'East' },
    A3: { input: 'East' },
    B2: { input: 'City' },
    B3: { input: 'City' },
    C2: { input: 'Raj' },
    C3: { input: 'Dev' },
    D2: { input: '4' },
    D3: { input: '6' },
  };
  const spec = {
    source: s.id,
    range: 'A1:D3',
    row: 0,
    detail: 1,
    levels: [2],
    value: 3,
    metric: 'sum' as const,
    share: 'value' as const,
    order: 'descending' as const,
    filtered: false,
    totals: true,
  };
  const out = buildPivot(b, spec, calculate(b));
  expect([2, 3, 4, 5, 6].map((i) => out.cells['B' + i].input)).toEqual([
    '10',
    '10',
    '6',
    '4',
    '10',
  ]);
  expect(() => buildPivot(b, { ...spec, levels: [1] }, calculate(b))).toThrow('distinct');
});
it('wraps only the specified image draw with a balanced local transform', () => {
  const src = 'q\n/Im1 Do\n/Im1 Do\nQ';
  const change = {
    kind: 'transform' as const,
    ordinal: 2,
    page: 0,
    rotation: 90 as const,
    x: 0,
    y: 0,
    scale: 100,
  };
  expect(drawTransform(src, 2, change)).toBe('q\n/Im1 Do\nq\n0 1 -1 0 1 0 cm\n/Im1 Do\nQ\nQ');
  expect(() => drawTransform(src, 2, { ...change, scale: 0 })).toThrow();
});
it('creates independent interactive PDF copies and refuses stale fields and incomplete ranges', async () => {
  const doc = await PDFDocument.create(),
    page = doc.addPage(),
    field = doc.getForm().createTextField('First');
  field.enableRequired();
  field.addToPage(page);
  const bytes = (await doc.save()).slice().buffer,
    fields = readFields(doc);
  const values = { A1: 'First', A2: 'Asha', A3: 'Ravi' };
  const data = prepareBatch(fields, values, 1, 2, 3);
  const zip = unzipSync(new Uint8Array(await filledArchive(bytes, data, 2)));
  for (const [i, want] of ['Asha', 'Ravi'].entries()) {
    const out = await PDFDocument.load(zip['form-row-' + (i + 2) + '.pdf']);
    expect(out.getForm().getTextField('First').getText()).toBe(want);
  }
  expect(() => prepareBatch(fields, values, 1, 2, 4)).toThrow('Row 4');
  expect(() => prepareBatch(fields, { ...values, B1: 'First' }, 1, 2, 3)).toThrow('Duplicate');
  field.setText('private');
  expect(() => prepareBatch(readFields(doc), values, 1, 2, 3)).toThrow('blank');
});
it('limits header merges to blank cells with data underneath', () => {
  expect(
    headerSpans(
      [
        ['Page', 'Costs', '', 'Total', ''],
        ['1', 'A', 'B', 'C', ''],
      ],
      1,
      true,
    ),
  ).toEqual([{ r: 0, first: 1, last: 2 }]);
});
it('selects files and one layout without exposing unrelated names or settings', async () => {
  const a = createTextFile('Shared.txt'),
    b = createTextFile('Private.txt');
  await putFile(a);
  await putFile(b);
  await putSetting('theme', 'contrast');
  await putSetting('collections-v1', JSON.stringify([{ name: 'Secret', id: 'z', ids: [b.id] }]));
  const profile = {
    'editor-layouts-v1': JSON.stringify([
      { name: 'Chosen', layout: { ids: [a.id], active: a.id, dual: false } },
    ]),
  };
  const data = await unpackLibrary(await exportLibrary(profile, [a.id]));
  expect(data.map((f) => f.name)).toEqual([a.name]);
  expect(data.groups).toBeUndefined();
  expect(data.profile?.theme).toBeUndefined();
  expect(data.profile?.['editor-layouts-v1']).toContain('Chosen');
  expect((await unpackLibrary(await exportLibrary(true, [a.id]))).profile?.theme).toBe('contrast');
  await expect(exportLibrary(false, ['removed'])).rejects.toThrow('missing');
});
it('renders template labels without executing input or changing original formulas', async () => {
  const b = blankBook();
  b.sheets[0].cells = { A1: { input: '{{Name}}' }, B1: { input: '=2+3' } };
  const src = await saveBook(b);
  const file = await fromLocalTemplate(src.id, 'Next', false, 'Name==3*7');
  expect(readNative(await file.blob.text()).sheets[0].cells).toMatchObject({
    A1: { input: "'=3*7" },
    B1: { input: '=2+3' },
  });
});
it('pastes a grid without modifying neighboring values and rejects oversize edits', () => {
  const before = [['X', 'Y']];
  expect(pasteBlock(before, '1\t2\r\n3\t4\r\n', 0, 1)).toEqual([
    ['X', '1', '2'],
    ['', '3', '4'],
  ]);
  expect(before).toEqual([['X', 'Y']]);
  expect(() => pasteBlock(before, 'Y\tZ', 0, 15)).toThrow();
});
it('filters results by calendar date and preserves sentence attribution', () => {
  expect(
    analyze(
      'Due 2026-01-31. Due 2026-02-01. Due 2026-02-31.',
      'type:action since:2026-02-01 until:2026-03-01',
    ).results,
  ).toBe('[2] Due 2026-02-01.');
  expect(() => analyze('A date', 'since:2026-02-30')).toThrow();
});
it('uses reversible exact translations in cells and recipes, rejecting ambiguous memory', () => {
  const raw = 'Good morning | காலை வணக்கம்\nTime\tसमय';
  expect(translateSaved(' Time\tGood morning\r\nLater', raw)).toEqual({
    matched: 2,
    remaining: 1,
    result: ' समय\tகாலை வணக்கம்\r\nLater',
  });
  expect(
    applyExtension(
      'समय',
      { version: 1, name: 'test', steps: ['reverse saved translations'] },
      '',
      raw,
    ),
  ).toBe('Time');
  expect(() => translateSaved('X', 'X|Y\nX|Z')).toThrow();
});
