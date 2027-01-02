import { it, expect } from 'vitest';
import { locate } from '../src/features/sheets/modern';
import { lookupExample } from '../src/features/sheets/desk/lookupExample';
import { blankBook } from '../src/features/sheets/model';
import { setCells } from '../src/features/sheets/operations';
import { calculate } from '../src/features/sheets/formulas';

it('matches linear results for both sort orders including duplicates, boundaries and gaps', () => {
  for (const search of [2, -2]) {
    const keys = [-10, 0, 3, 3, 4, 8, 15].sort((a, b) => search * (a - b));
    for (const key of [-20, -10, -5, 0, 3, 5, 7, 15, 18]) {
      for (const mode of [-1, 0, 1]) {
        const found = locate(key, keys, mode, search);
        const expected = locate(key, keys, mode);
        expect(keys[found]).toBe(keys[expected]);
        if (mode === 0) expect(found).toBe(expected);
      }
    }
  }
  expect(locate('blue', ['YELLOW', 'Blue', 'amber'], 0, -2)).toBe(1);
  expect(() => locate('B*', ['BLUE', 'GREEN'], 2, 2)).toThrow();
  expect(() => locate(2, [1, '2', 3], 0, 2)).toThrow();
  expect(() => locate(1, [1, 3, 2], 0, 2)).toThrow();
});
it('calculates sorted scalar and spilling lookups from formulas and the builder', () => {
  const b = blankBook();
  b.sheets[0] = setCells(b.sheets[0], {
    A1: '30',
    A2: '20',
    A3: '10',
    B1: 'X',
    B2: 'Y',
    B3: 'Z',
    C1: 'a',
    C2: 'b',
    C3: 'c',
    D1: lookupExample('A1:C3', '22', false, false, -2, -1),
    D2: '=XMATCH(22,A1:A3,1,-2)',
    D3: '=XMATCH(22,A1:A3,0,-2)',
    D4: '=XLOOKUP(22,A1:A3,B1:B3,"missing",0,-2)',
    D5: '=XMATCH(20,A1:A3,0,2)',
    D6: '=XLOOKUP("B",C1:C3,A1:A3,"missing",0,2)',
  });
  expect(calculate(b)[b.sheets[0].id]).toMatchObject({
    D1: 'Y',
    E1: 'b',
    D2: 1,
    D3: '#N/A',
    D4: 'missing',
    D5: '#VALUE!',
    D6: 20,
  });
});
