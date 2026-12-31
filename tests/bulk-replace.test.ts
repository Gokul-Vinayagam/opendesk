import { it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { initial, Revision } from '../src/features/collections/revisions/rules';
import { transform } from '../src/features/collections/revisions/transform';
import { saveReviewed } from '../src/features/collections/revisions/batch';
import { createTextFile, getFile, putFile, getSetting } from '../src/lib/storage';
import { deck, item, readDeck } from '../src/features/slides/model';
import { blankBook } from '../src/features/sheets/model';
import { calculate } from '../src/features/sheets/formulas';
import { buildPivot } from '../src/features/sheets/pivot';
import { readNative } from '../src/features/sheets/validate';
import { defaultSetup, readWriter } from '../src/features/writer/model';
import { projectType } from '../src/features/ocr/types';
import { combine } from '../src/features/workbench/draft';
const rules = { ...initial, find: 'North', value: 'East' };
function source(name: string, data: BlobPart, type = 'text/plain') {
  const blob = new Blob([data], { type });
  return { ...createTextFile(name), blob, type, size: blob.size };
}
async function ready(file = source('memo.txt', 'North'), options = rules) {
  const output = await transform({ file, rules: options });
  if (!output) throw Error('Expected changes');
  return { source: file, output };
}
it('applies literal, longest-first, non-cascading pairs with Unicode boundaries', () => {
  const edit = new Revision({
    ...initial,
    mode: 'pairs',
    pairs: 'New|Old\nNew York|City\nCity|$&\n{{A}}|X',
  });
  expect(edit.line('New York City {{A}}', '')).toBe('City $& X');
  expect(edit.count).toBe(3);
  expect(new Revision({ ...rules, whole: true }).line('North Northा _North (North)', '')).toBe(
    'East Northा _North (East)',
  );
  expect(new Revision({ ...initial, mode: 'duplicates' }).line('One One One ஆ ஆ\nஆ', '')).toBe(
    'One ஆ\nஆ',
  );
  expect(() => new Revision({ ...initial, mode: 'pairs', pairs: 'a|b\na|c' })).toThrow(
    /Conflicting/,
  );
  expect(() => new Revision(rules).line('North'.repeat(10001), '')).toThrow(/Too many/);
});
it('replaces a phrase across bold runs and headers, preserving the suffix and identity of the original', async () => {
  const doc = {
    version: 1,
    id: 'original',
    name: 'Brief',
    setup: { ...defaultSetup, first: { header: 'North', footer: '', numbers: true } },
    body: {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'No', marks: [{ type: 'bold' }] },
            { type: 'text', text: 'rth wind' },
          ],
        },
      ],
    },
  };
  const { output } = await ready(source('Brief.opendoc', JSON.stringify(doc)));
  const result = readWriter(await output.blob.text());
  expect(result.id).toBe(output.id);
  expect(result.setup.first?.header).toBe('East');
  expect(result.body.content?.[0].content).toEqual([
    { type: 'text', text: 'East', marks: [{ type: 'bold' }] },
    { type: 'text', text: ' wind' },
  ]);
});
it('protects formulas, numeric inputs and quoted strings and rebuilds linked summaries', async () => {
  const b = blankBook(),
    s = b.sheets[0];
  s.cells = {
    A1: { input: 'Team' },
    B1: { input: 'Value' },
    A2: { input: 'North' },
    B2: { input: '9' },
    C2: { input: '="North"' },
  };
  b.sheets.push(
    buildPivot(
      b,
      {
        source: s.id,
        range: 'A1:B2',
        row: 0,
        value: 1,
        metric: 'sum',
        totals: true,
        order: 'source',
        filtered: false,
        share: 'value',
      },
      calculate(b),
    ),
  );
  const { output } = await ready(source('Data.opensheet', JSON.stringify(b)), {
    ...rules,
    value: '=1+1',
  });
  const result = readNative(await output.blob.text());
  expect(result.sheets[0].cells).toMatchObject({
    A2: { input: "'=1+1" },
    B2: { input: '9' },
    C2: { input: '="North"' },
  });
  expect(result.sheets[1].cells.A2.input).toContain('=1+1');
  expect(result.sheets[1].id).toBe(b.sheets[1].id);
});
it('keeps rich slide text, table cells and speaker notes aligned', async () => {
  const d = deck('North'),
    s = d.slides[0];
  s.notes = 'North';
  s.items[0].runs = [{ text: 'No', bold: true }, { text: 'rth' }];
  const table = item('table');
  table.rows![1][0] = 'North';
  s.items.push(table);
  const { output } = await ready(source('show.openslides', JSON.stringify(d)));
  const result = readDeck(await output.blob.text()).slides[0];
  expect(result.notes).toBe('East');
  expect(result.items[0].runs).toEqual([{ text: 'East', bold: true }]);
  expect(result.items[1].rows![1][0]).toBe('East');
});
it('keeps OCR originals and page geometry alongside corrected lines', async () => {
  const line = { text: 'North', original: 'Nrth', box: { x0: 1 } };
  const { output } = await ready(
    source(
      'scan.ocr',
      JSON.stringify({ version: 1, languages: ['eng'], pages: [{ number: 3, lines: [line] }] }),
      projectType,
    ),
  );
  expect(JSON.parse(await output.blob.text()).pages[0].lines[0]).toEqual({ ...line, text: 'East' });
  expect(output.samples[0].where).toBe('Page 3');
});
it('prepares only editable form text and skips locked or password values', async () => {
  const pdf = await PDFDocument.create(),
    page = pdf.addPage(),
    form = pdf.getForm();
  for (const name of ['input', 'locked', 'private']) {
    const f = form.createTextField(name);
    f.addToPage(page);
    f.setText('North');
    if (name === 'locked') f.enableReadOnly();
    if (name === 'private') f.enablePassword();
  }
  const file = source('data.pdf', (await pdf.save()).slice().buffer as ArrayBuffer);
  const { output } = await ready(file, { ...rules, forms: true });
  const result = (
    await PDFDocument.load(new Uint8Array(await output.blob.arrayBuffer()))
  ).getForm();
  expect(output.count).toBe(1);
  expect(result.getTextField('input').getText()).toBe('East');
  expect(result.getTextField('locked').getText()).toBe('North');
  expect(result.getTextField('private').getText()).toBe('North');
});
it('revises supported PDF runs and refuses a whole-word page edit', async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage().drawText('North North');
  const file = source('test.pdf', (await pdf.save()).slice().buffer as ArrayBuffer);
  expect((await ready(file)).output.count).toBe(2);
  await expect(ready(file, { ...rules, whole: true })).rejects.toThrow(/literal/);
});
it('rolls back all writes if a later source changes even at the same size and timestamp', async () => {
  const a = await ready(),
    b = await ready();
  await putFile(a.source);
  await putFile(b.source);
  await putFile({ ...b.source, blob: new Blob(['South']) });
  await expect(saveReviewed([a, b], true)).rejects.toThrow(/changed/);
  expect(await getFile(a.output.id)).toBeUndefined();
  const result = await saveReviewed([a], true);
  expect(await (await getFile(a.output.id))?.blob.text()).toBe('East');
  expect(await (await getFile(a.source.id))?.blob.text()).toBe('North');
  expect(combine(JSON.parse((await getSetting('draft-v1:' + result.room))!)).text).toContain(
    'North → East',
  );
});
