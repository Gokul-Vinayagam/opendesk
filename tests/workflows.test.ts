import { it, expect } from 'vitest';
import { blankBook } from '../src/features/sheets/model';
import { calculate } from '../src/features/sheets/formulas';
import { setCells } from '../src/features/sheets/operations';
import { pageSlices, pageSelection } from '../src/features/writer/pagination';
it('looks up text and numbers in both directions, including fallback and wildcard modes', () => {
  const b = blankBook('Lookups');
  b.sheets[0] = setCells(b.sheets[0], {
    A1: 'East',
    A2: 'West',
    A3: 'East',
    B1: '20',
    B2: '30',
    B3: '50',
    C1: '=XLOOKUP("east",A1:A3,B1:B3)',
    C2: '=XLOOKUP("East",A1:A3,B1:B3,"missing",0,-1)',
    C3: '=XMATCH("w*",A1:A3,2)',
    C4: '=XLOOKUP(39,B1:B3,A1:A3,"missing",-1)',
    C5: '=XLOOKUP(17,B1:B3,A1:A3,"missing")',
    D1: '=TEXTBEFORE("a/b/c","/",-1)',
    D2: '=TEXTAFTER("ab-CD","B-",1,1)',
    D3: '=CONCAT(A1:A3)',
    D4: '=XMATCH("other",A1:A3)',
  });
  expect(calculate(b)[b.sheets[0].id]).toMatchObject({
    C1: 20,
    C2: 50,
    C3: 2,
    C4: 'West',
    C5: 'missing',
    D1: 'a/b',
    D2: 'CD',
    D3: 'EastWestEast',
    D4: '#N/A',
  });
});
it('respects protected lines, explicit breaks and custom print order', () => {
  expect(pageSlices(165, 100, [98, 78, 120], [], [{ start: 80, end: 119 }])[0].end).toBe(78);
  expect(pageSlices(165, 100, [98, 78, 120], [91], [{ start: 80, end: 119 }])[0].end).toBe(91);
  expect(pageSelection('3,1-2,2', 3)).toEqual([3, 1, 2]);
  expect(pageSelection('2-4', 3)).toEqual([]);
});
import { script, examples } from '../src/features/sheets/desk/script';
it('previews both script dialects without touching the original, refuses unsupported actions and loops', () => {
  const s = blankBook().sheets[0];
  expect(script(s, examples.py, 'py')).toEqual(script(s, examples.bas, 'bas'));
  expect(script(s, examples.py, 'py')).toMatchObject({ A5: '50', B3: '15' });
  expect(script(s, 'Range("C3").Value = (1 + 2) * 3', 'bas')).toEqual({ C3: '9' });
  expect(() => script(s, 'sheet["A1"] = 5\nimport os', 'py')).toThrow();
  expect(() => script(s, examples.bas.replace('To 5', 'To 99999'), 'bas')).toThrow();
  expect(() => script(s, 'sheet["A2"] = 1 / 0', 'py')).toThrow();
  expect(s.cells).toEqual({});
});
import { detectRows, literal } from '../src/features/ocr/table';
it('preserves a missing table cell and prevents OCR values becoming formulas', () => {
  const lines = ['Name', 'Qty', 'Cost', 'Desk', '99'].map((text, i) => {
    const x0 = [0, 80, 150, 0, 150][i],
      y0 = i < 3 ? 0 : 30;
    return {
      text,
      original: text,
      box: { x0, x1: x0 + 20, y0, y1: y0 + 10 },
      words: [],
      confidence: 100,
      block: 0,
      paragraph: 0,
    };
  });
  expect(detectRows(lines)).toEqual([
    ['Name', 'Qty', 'Cost'],
    ['Desk', '', '99'],
  ]);
  expect(['=5', '0123', '2.1'].map(literal)).toEqual(["'=5", "'0123", '2.1']);
});
import { features, recognize } from '../src/features/ocr/pattern';
it('recognizes a labelled ink sample across small position changes and rejects blank crops', () => {
  const image = (x: number) =>
    features(
      Array.from({ length: 100 }, (_, i) => (i % 10 === x ? 0 : 255)),
      10,
    );
  const samples = [{ label: '1', pixels: image(4) }];
  expect(recognize(image(7), samples)[0][0]).toBe('1');
  expect(() => features([255, 255, 255, 255], 2)).toThrow();
});
