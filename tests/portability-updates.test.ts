import { expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { strFromU8, unzipSync } from 'fflate';
import { defaultSetup, paragraph, readWriter } from '../src/features/writer/model';
import { native } from '../src/features/workbench/review/native';
import { alignRuns } from '../src/features/workbench/review/alignRuns';
import { pdf } from '../src/features/workbench/review/pdf';
import { contentLines } from '../src/features/pdf/contentLines';
import { deck, item } from '../src/features/slides/model';
import { odpExport } from '../src/features/slides/odpExport';
import { pptxFrame, pictureFrame } from '../src/features/slides/pptxFrame';
import { framedText } from '../src/features/slides/stillFrame';
import { PivotAxis } from '../src/features/sheets/pivotExchange';
import { cleanRows, reviewedRows, defaults } from '../src/features/workbench/cleanRows';
import { applyExtension } from '../src/features/workbench/extensions';
import { filterRows, applyVisibleRows } from '../src/features/workbench/sharedGrid';
const job = { id: 'merged', name: 'Merged', chosen: [0] };
it('compares editable runs around a new paragraph without shifting later changes', () => {
  const runs = (...values: string[]) =>
    values.map((text, index) => ({ text, index, name: 'Word' }));
  const a = alignRuns(runs('A', 'B', 'C', 'D'), runs('New', 'A', 'B', 'Revised', 'D'));
  expect(a.skipped).toBe(1);
  expect([...a.matched]).toEqual([['2', { index: 3, text: 'Revised', name: 'Word' }]]);
  expect(alignRuns(runs('A'), runs('B', 'C')).matched.size).toBe(0);
});
it('selects individual table cells with their formatting and keeps structural changes together', async () => {
  const doc = (...values: string[]) =>
    new Blob([
      JSON.stringify({
        version: 1,
        id: 'file',
        name: 'doc',
        setup: defaultSetup,
        body: {
          type: 'doc',
          content: [
            {
              type: 'table',
              content: [
                {
                  type: 'tableRow',
                  content: values.map((v) => ({ type: 'tableCell', content: [paragraph(v)] })),
                },
              ],
            },
          ],
        },
      }),
    ]);
  const left = doc('Old', 'Keep');
  const result = await native({ ...job, ext: 'opendoc', left, right: doc('New', 'Change') });
  expect(result.items.map((v) => v.where)).toEqual([
    'Block 1 · Row 1 · Cell 1',
    'Block 1 · Row 1 · Cell 2',
  ]);
  const cells = readWriter(await result.blob!.text()).body.content![0].content![0].content!;
  expect(cells.map((c) => c.content![0])).toEqual([paragraph('New'), paragraph('Keep')]);
  expect((await native({ ...job, ext: 'opendoc', left, right: doc('Only') })).items[0].where).toBe(
    'Block 1',
  );
});
it('accepts only structural MCID tags and preserves nesting', () => {
  expect(contentLines('/P << /MCID 0 >> BDC /Span BMC EMC EMC')).toBe(
    '/P << /MCID 0 >> BDC\n/Span BMC\nEMC\nEMC',
  );
  for (const props of [
    '/MCID 1 /ActualText (private)',
    '/MCID -1',
    '/MCID 1 /Alt (x)',
    '/MCID 2147483648',
    '/MCID (x)',
    '/MCID 0 /MCID 1',
  ])
    expect(() => contentLines('/P <<' + props + '>> BDC EMC')).toThrow();
  expect(() => contentLines('/P<</MCID 1>>BDC')).toThrow();
});
it('only adds and removes selected trailing pages in a new PDF', async () => {
  async function make(...widths: number[]) {
    const d = await PDFDocument.create();
    widths.forEach((w) => d.addPage([w, 300]));
    return new Blob([(await d.save()).slice().buffer]);
  }
  const a = await make(100, 200),
    b = await make(110, 210, 310, 410);
  const merge = async (left: Blob, right: Blob, chosen: number[]) => {
    const result = await pdf({ ...job, ext: 'pdf', left, right, chosen });
    const d = await PDFDocument.load(new Uint8Array(await result.blob!.arrayBuffer()));
    return d.getPages().map((p) => p.getWidth());
  };
  expect(await merge(a, b, [1, 3])).toEqual([100, 210, 410]);
  expect(await merge(b, a, [0, 2])).toEqual([100, 210, 410]);
  expect(await merge(b, a, [2, 3])).toEqual([110, 210]);
});
it('exports portrait ODP and shifts the PDF search layer with the slide', async () => {
  const d = deck();
  d.widthInches = 7.5;
  d.heightInches = 10;
  d.slides[0].items = [{ ...item('text'), x: 0, y: 0, width: 640, height: 320, text: 'Notes' }];
  const zip = unzipSync(new Uint8Array(await odpExport(d)));
  expect(strFromU8(zip['styles.xml'])).toContain(
    'fo:page-width="7.5in" fo:page-height="10in" style:print-orientation="portrait"',
  );
  expect(strFromU8(zip['content.xml'])).toContain(
    'svg:x="0in" svg:y="2.890625in" svg:width="3.75in"',
  );
  const line = {
    text: 'One',
    original: 'One',
    confidence: 1,
    block: 0,
    paragraph: 0,
    words: [],
    box: { x0: 0, y0: 0, x1: 640, y1: 320 },
  };
  expect(framedText([line], pptxFrame(d))[0].box).toEqual({ x0: 0, y0: 277.5, x1: 360, y1: 457.5 });
  d.restoreFrame = true;
  expect(framedText([line], pptxFrame(d))).toEqual([]);
  expect(() => odpExport(d)).toThrow(/outside/);
});
it('does not merge an ambiguous pivot label with a number', () => {
  const axis = new PivotAxis(0);
  axis.index(2);
  axis.index('Unknown');
  expect(() => axis.index('2')).toThrow(/identical/);
  expect(axis.index('')).toBe('<x v="2"/>');
  expect(() => axis.index('(blank)')).toThrow(/distinguish/);
  expect(() => axis.index('  ')).toThrow();
});
it('maps filtered and sorted corrections back by original identity, even for duplicates', () => {
  const rows = [
    ['id', 'v'],
    ['x2', 'bad'],
    ['hidden', 'bad'],
    ['x1', 'bad'],
    ['x1', 'bad'],
  ];
  const view = filterRows(rows, 0, 'x', true, 1);
  const result = cleanRows(view, 1, {
    ...defaults,
    column: 1,
    pairs: 'bad\tgood\ngood\twrong',
    duplicates: true,
  });
  const picked = reviewedRows(view, result.changes, new Set([3]));
  expect(applyVisibleRows(rows, view, picked.chosen)).toEqual([
    rows[0],
    rows[1],
    rows[2],
    ['x1', 'good'],
  ]);
  expect(rows[3][1]).toBe('bad');
  expect(() => applyVisibleRows(structuredClone(rows), view, picked.chosen)).toThrow(/changed/);
});
it('normalizes a single column, preserves the other cells and rejects duplicate keys', () => {
  const raw = 'e\u0301';
  const opts = { ...defaults, unicode: true, onlyColumn: true, pairs: 'é\tOK\nold\t' };
  expect(
    cleanRows(
      [
        [raw, raw],
        ['old', 'yes'],
      ],
      0,
      opts,
    ).output,
  ).toEqual([
    ['OK', raw],
    ['', 'yes'],
  ]);
  for (const pairs of ['a\t1\na\t2', 'é\t1\n' + raw + '\t2', 'x', '\tx', 'x\ty\tz'])
    expect(() => cleanRows([['a']], 0, { ...opts, pairs })).toThrow();
  expect(
    applyExtension(raw + '\n' + raw, {
      version: 1,
      name: 'clean',
      steps: ['normalize Unicode in TSV records'],
    }),
  ).toBe(raw + '\né');
});
it('fits a rendered picture to the exact page without a second set of margins', () => {
  for (const [widthInches, heightInches] of [
    [4, 40],
    [40, 2],
    [9, 16],
    [8, 8],
    [10, 7.5],
    [13.33333, 7.5],
  ]) {
    const { size, box } = pictureFrame({ widthInches, heightInches });
    const { x, y, w, h } = pptxFrame(size).position(box);
    expect(x).toBeCloseTo(0);
    expect(y).toBeCloseTo(0);
    expect(w).toBeCloseTo(widthInches);
    expect(h).toBeCloseTo(heightInches);
  }
});
