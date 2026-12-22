import { it, expect } from 'vitest';
import { blankBook, blankSheet } from '../src/features/sheets/model';
import { setCells, pasteCells } from '../src/features/sheets/operations';
import { readNative } from '../src/features/sheets/validate';
import { importBook, exportBook } from '../src/features/sheets/io';
import { calculate } from '../src/features/sheets/formulas';
import { trace, suggestion } from '../src/features/sheets/desk/trace';
import {
  combination,
  separate,
  convert,
  invoice,
  profile,
  duplicateCells,
} from '../src/features/sheets/desk/data';
import { visibleRows } from '../src/features/sheets/analysis';
import { alterStructure } from '../src/features/sheets/structure';
import { printHtml } from '../src/features/sheets/printing';
it('retains borders, rotation, strike, font, page settings, cell locks and web links in Excel', async () => {
  const b = blankBook(),
    s = b.sheets[0];
  b.structureLocked = true;
  s.protected = true;
  s.cells.A1 = {
    input: 'Website',
    style: {
      font: 'Georgia',
      vertical: 'bottom',
      rotation: -45,
      indent: 2,
      strike: true,
      border: true,
    },
    link: 'https://example.org/',
    unlocked: true,
  };
  s.cells.B2 = { input: '=1+1', style: { font: 'Arial', rotation: 30 } };
  s.paper = {
    size: 'Letter',
    titles: true,
    margin: 20,
    scale: 75,
    header: 'Q1 & Q2',
    footer: 'India',
    breaks: [1],
    grid: false,
    headings: true,
  };
  const file = exportBook(b, calculate(b), 'xlsx')[0];
  const copy = importBook(await file.blob.arrayBuffer(), 'copy.xlsx');
  expect(copy.structureLocked).toBe(true);
  const t = copy.sheets[0];
  expect(t.cells.A1).toMatchObject(s.cells.A1);
  expect(t.cells.B2).toMatchObject(s.cells.B2);
  expect(t.protected).toBe(true);
  expect(t.paper).toMatchObject(s.paper);
  expect(setCells(t, { A1: 'Updated' }).cells.A1.input).toBe('Updated');
  expect(() => pasteCells(t, 'A1', [['ok', 'no']])).toThrow('protected');
  expect(readNative(JSON.stringify(copy)).sheets[0].cells.A1.link).toBe('https://example.org/');
});
it('rejects unsafe cell URLs, image schemes, font names and print metadata', () => {
  const b = blankBook(),
    s = b.sheets[0];
  for (const fields of [
    { picture: 'data:text/html,abc' },
    { link: 'javascript:alert()' },
    { style: { font: 'x;">' } },
  ]) {
    s.cells.A1 = { input: 'a', ...fields };
    expect(() => readNative(JSON.stringify(b))).toThrow();
  }
  s.cells = {};
  s.paper = { scale: Infinity, breaks: [-1] };
  expect(() => readNative(JSON.stringify(b))).toThrow();
});
it('traces direct references, including quoted sheets, ranges and names without matching strings', () => {
  const b = blankBook(),
    s = b.sheets[0],
    t = blankSheet('Sheet two');
  b.sheets.push(t);
  b.names.TOTAL = { range: 'D1:D4', sheet: s.id };
  t.cells.A1 = { input: '=SUM(Sheet1!$A$1:B2,TOTAL)+LEN("C1")' };
  s.cells.B2 = { input: "='Sheet two'!A2" };
  expect(trace('Trace dependents', b, s, 'B2')).toEqual([{ sheet: t, range: 'A1' }]);
  expect(trace('Trace precedents', b, t, 'A1').map((v) => v.range)).toEqual(['A1:B2', 'D1:D4']);
  expect(trace('Trace precedents', b, s, 'B2')[0].sheet.id).toBe(t.id);
  expect(suggestion('average b1:b9', 'Z1')).toBe('=AVERAGE(B1:B9)');
});
it('protects adjacent data and treats text fragments as literal values', () => {
  const s = setCells(blankSheet(), { A1: 'one,=2+2', A2: 'two, three', B2: 'occupied' });
  expect(() => separate(s, 'A1:A2', ',')).toThrow('B2');
  expect(separate(s, 'A1', ',').cells.B1.input).toBe("'=2+2");
  expect(convert(s, 'A2', 'Uppercase', {}).cells.A2.input).toBe('TWO, THREE');
});
it('profiles selections and produces value copies without touching sources', () => {
  const b = blankBook(),
    s = pasteCells(b.sheets[0], 'A1', [
      ['Type', 'Cost'],
      ['A', '10'],
      ['B', '5'],
      ['A', '10'],
    ]);
  b.sheets = [s, setCells(blankSheet('Other'), { B2: '20' })];
  const v = calculate(b);
  expect(profile([5, 10, 10, ''])).toMatchObject({ Median: 10, Sum: 25, Duplicates: 1, Blanks: 1 });
  expect(duplicateCells(s, 'B2:B4', v, true).cells.B4.input).toBe('');
  expect(combination(b, s, 'A1:B4', v, 'Split sheets', '')).toHaveLength(2);
  expect(combination(b, s, 'A1:B4', v, 'Consolidate', b.sheets[1].id)[0].cells.B2.input).toBe('30');
  expect(s.cells.B4.input).toBe('10');
  const t = setCells(invoice(b), { B2: '2', C2: '50' });
  expect(calculate({ ...b, sheets: [t] })[t.id].D14).toBe(118);
});
it('moves groups and breaks on structural edits and escapes print text', () => {
  const b = blankBook(),
    s = b.sheets[0];
  s.groups = [{ range: 'A2:C3', hidden: true }];
  s.paper = { watermark: '<test>', breaks: [3], headings: true };
  s.printArea = 'A1:C5';
  expect(visibleRows(s, {}).slice(0, 2)).toEqual([0, 3]);
  const t = alterStructure(b, s.id, 'row', 0, false).sheets[0];
  expect(t.groups?.[0].range).toBe('A3:C4');
  expect(t.paper?.breaks).toEqual([4]);
  expect(printHtml(t, {})).toContain('&lt;test&gt;');
  expect(printHtml(t, {})).toContain('data-page-break');
});
it('runs scenario comparisons and goal seek without committing trials', async () => {
  const { trials } = await import('../src/features/sheets/desk/trials');
  const b = blankBook(),
    s = b.sheets[0];
  s.cells = { A1: { input: '2' }, B1: { input: '=A1*5' } };
  const t = { sheet: s.id, source: 'A1', output: 'B1', list: '1,2,3', goal: false };
  expect(trials(b, t)).toEqual([
    ['1', '5'],
    ['2', '10'],
    ['3', '15'],
  ]);
  expect(+trials(b, { ...t, goal: true, list: '40,0,16' })[0][0]).toBe(8);
  expect(() => trials(b, { ...t, goal: true, list: '99,1,5' })).toThrow('opposite sides');
  expect(s.cells.A1.input).toBe('2');
});
it('runs whitelisted cleanup steps atomically and preserves input on errors', async () => {
  const { recipe } = await import('../src/features/sheets/desk/recipe');
  const s = setCells(blankSheet(), { A1: '  north ' });
  expect(recipe(s, 'A1', ['Trim spaces', 'Uppercase', 'Mark bold']).cells.A1).toMatchObject({
    input: 'NORTH',
    style: { bold: true },
  });
  expect(() => recipe(s, 'A1', ['Trim spaces', 'To number'])).toThrow('convert');
  expect(() => recipe(s, 'A1', ['Unsupported'])).toThrow();
  expect(s.cells.A1.input).toBe('  north ');
});
