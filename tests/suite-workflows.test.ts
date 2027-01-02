import { expect, it } from 'vitest';
import { PDFDocument, PDFName, PDFRawStream, StandardFonts, decodePDFRawStream } from 'pdf-lib';
import { unzipSync, strFromU8 } from 'fflate';
import { contentBytes } from '../src/features/pdf/contentBytes';
import { replaceContent } from '../src/features/pdf/replaceContent';
import { embeddedWidth } from '../src/features/pdf/replacementFont';
import { blankBook } from '../src/features/sheets/model';
import { calculate } from '../src/features/sheets/formulas';
import { buildPivot } from '../src/features/sheets/pivot';
import { exportBook, importBook } from '../src/features/sheets/io';
import { presenterFrame } from '../src/features/slides/presenterFrame';
import { deck, item, readDeck } from '../src/features/slides/model';
import { defaultSetup, paragraph, readWriter } from '../src/features/writer/model';
import { native } from '../src/features/workbench/review/native';
import { auditRows } from '../src/features/workbench/audit';
import { applyExtension } from '../src/features/workbench/extensions';
import { validRules, readRules } from '../src/features/workbench/columnChecks';
import { supportsPull } from '../src/features/workbench/deviceUpdate';
import { checkOfficeLink } from '../src/features/workbench/officeLink';

const json = (v: unknown) => new Blob([JSON.stringify(v)]);
const job = { name: 'Review', id: 'copy' };
it('keeps layout independent from running text on a recovered Writer copy', async () => {
  const first = {
    version: 1,
    name: 'Letter',
    id: 'doc',
    setup: { ...defaultSetup, header: 'Old', footer: 'Keep' },
    body: { type: 'doc', content: [paragraph('Body')] },
  };
  const incoming = {
    ...first,
    setup: { ...first.setup, margin: 28, header: 'New', footer: 'Replace' },
  };
  const result = await native({
    ...job,
    ext: 'opendoc',
    left: json(first),
    right: json(incoming),
    chosen: [1],
  });
  expect(result.items.map((x) => x.where)).toEqual([
    'Paper, layout and numbering',
    'Default header',
    'Default footer',
  ]);
  expect(readWriter(await result.blob!.text()).setup).toEqual({ ...first.setup, header: 'New' });
});
it('applies one selected slide object while preserving local notes and design', async () => {
  const d = deck(),
    s = d.slides[0];
  s.items = [item('text'), item('text')];
  const other = structuredClone(d);
  const next = other.slides[0];
  next.notes = 'Other notes';
  next.background = '#efefef';
  next.items[1].text = 'New ending';
  next.items[0].x = 44;
  const input = { ...job, ext: 'openslides', left: json(d), right: json(other) };
  const preview = await native(input);
  const chosen = preview.items.findIndex((x) => x.where.endsWith('Object 2'));
  const output = await native({ ...input, chosen: [chosen] });
  expect(readDeck(await output.blob!.text()).slides[0]).toEqual({
    ...s,
    items: [s.items[0], next.items[1]],
  });
  next.items.reverse();
  const moved = { ...input, right: json(other) };
  const layer = (await native(moved)).items.findIndex((v) => v.where.endsWith('Layer order'));
  const reordered = await native({ ...moved, chosen: [layer] });
  expect(readDeck(await reordered.blob!.text()).slides[0]).toEqual({
    ...s,
    items: [...s.items].reverse(),
  });
});
it('presents a portrait frame, keeping the canvas visible if an object leaves the restored region', () => {
  const d = deck(),
    s = d.slides[0];
  d.widthInches = 9;
  d.heightInches = 16;
  d.restoreFrame = true;
  s.items = [{ ...item(), x: 540, width: 200 }];
  expect(presenterFrame(d, s)).toMatchObject({ outer: { aspectRatio: '9 / 16' }, fallback: false });
  s.items[0].x = 0;
  const view = presenterFrame(d, s);
  expect(view.fallback).toBe(true);
  expect(parseFloat(String(view.inner.width))).toBeCloseTo(100);
  expect(parseFloat(String(view.inner.top))).toBeGreaterThan(0);
});
it('reopens linked XLSX pivots with real missing row and column labels', async () => {
  const b = blankBook(),
    s = b.sheets[0];
  const source = [
    ['Zone', 'Year', 'Units'],
    ['North', '2024', '10'],
    ['', '2025', '25'],
    ['South', '', '6'],
  ];
  source.forEach((row, r) =>
    row.forEach((input, c) => {
      if (input) s.cells['ABC'[c] + (r + 1)] = { input };
    }),
  );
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
  const xml = strFromU8(
    unzipSync(new Uint8Array(bytes))['xl/pivotCache/pivotCacheDefinition2.xml'],
  );
  expect(xml.match(/containsBlank="1"/g)).toHaveLength(2);
  expect(xml.match(/<m\/>/g)).toHaveLength(2);
  expect(importBook(bytes, 'data.xlsx').sheets[1].pivot).toMatchObject({ row: 0, column: 1 });
});
it('accepts WinAnsi bytes and line continuation only in PDF literal tokens', async () => {
  const binary = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
  expect(() => contentBytes(binary('/Badé 12 Tf'))).toThrow();
  expect(contentBytes(binary('(Caf\\\r\né) Tj'))).toBe('<436166e9> Tj');
  const pdf = await PDFDocument.create(),
    page = pdf.addPage(),
    font = await pdf.embedFont(StandardFonts.Helvetica);
  page.node.setFontDictionary(PDFName.of('F'), font.ref);
  page.node.set(
    PDFName.of('Contents'),
    pdf.context.register(
      pdf.context.flateStream(binary('BT /F 14 Tf (Café Paris) Tj (Résumé) Tj ET')),
    ),
  );
  const updated = await replaceContent((await pdf.save()).slice().buffer, {
    kind: 'text',
    find: 'Café Paris',
    text: 'Café',
    page: 0,
  });
  const copy = await PDFDocument.load(updated);
  const obj = copy.getPage(0).node.Contents()!;
  const raw = copy.context.lookup('asArray' in obj ? obj.asArray()[0] : obj);
  if (!(raw instanceof PDFRawStream)) throw Error();
  const code = new TextDecoder().decode(decodePDFRawStream(raw).decode()).toLowerCase();
  expect(code).toContain('<436166e9> tj');
  expect(code).toContain('<52e973756de9> tj');
});
it('uses the width of the original WinAnsi byte for subset characters', async () => {
  const ctx = (await PDFDocument.create()).context;
  const dict = ctx.obj({
    Subtype: 'TrueType',
    Encoding: 'WinAnsiEncoding',
    FirstChar: 128,
    LastChar: 128,
    Widths: [650],
    FontDescriptor: { Flags: 32, FontFile2: ctx.register(ctx.flateStream('fixture')) },
  });
  expect(embeddedWidth(dict, '€', '€€')).toBe(1300);
  expect(() => embeddedWidth(dict, '€', '£')).toThrow();
});
it('requires matching Office extensions before passing either file to the parser', async () => {
  for (const name of ['x.DOCX', 'X.xlsx', 'x.pptx']) expect(supportsPull(name)).toBe(true);
  expect(supportsPull('x.xlsm')).toBe(false);
  await expect(
    checkOfficeLink({ name: 'x.docx', blob: new Blob() }, new File([], 'x.xlsx')),
  ).rejects.toThrow(/matching/);
});
it('checks blanks, repeated values, days and numeric limits with original row offsets', () => {
  const rules = validRules(
    [
      { column: 1, kind: 'required', value: '' },
      { column: 1, kind: 'unique', value: '' },
      { column: 2, kind: 'date', value: '' },
      { column: 3, kind: 'minNumber', value: '0' },
    ],
    4,
  );
  const rows = [
    ['A', 'é', '2024-02-29', '2'],
    ['B', ' e\u0301 ', '2025-02-29', '-2'],
    ['C', '', '', ''],
  ];
  const issues = auditRows(rows, 0, 0, 4, rules);
  expect(issues.map((v) => v.row)).toEqual([6, 7]);
  expect(issues[0].issue).toContain('Repeated value from row 5');
  expect(issues[0].issue).toContain('Date');
  expect(issues[0].issue).toContain('Minimum');
  expect(issues[1].issue).toContain('Missing value');
});
it('loads rules for matching columns only and rejects invalid or excessive instructions', () => {
  const columns = ['Code', 'Tier'],
    checks = [{ column: 1, kind: 'list', value: 'One|Two' }];
  const raw = JSON.stringify({ version: 1, columns, checks });
  expect(readRules(raw, columns)).toEqual(checks);
  expect(() => readRules(raw, [...columns].reverse())).toThrow();
  expect(() => validRules([...checks, ...checks], 2)).toThrow();
  expect(() => validRules(Array(21).fill(checks[0]), 2)).toThrow();
  for (const kind of ['constructor', '__proto__', 'unknown', 'maxNumber', 'max'])
    expect(() => validRules([{ column: 0, kind, value: 'bad' }], 2)).toThrow();
  expect(
    auditRows(
      [
        ['A', 'Two'],
        ['B', 'Three'],
      ],
      0,
      0,
      0,
      readRules(raw, columns),
    ),
  ).toHaveLength(1);
});
it('checks all columns in a TSV recipe without changing the data', () => {
  expect(
    applyExtension('ID\tCity\nA\t\nB\tChennai', {
      name: 'Review',
      version: 1,
      steps: ['audit all required TSV columns (with header)'],
    }),
  ).toContain('Row 2 · Column 2 · Missing value');
});
