import { expect, it } from 'vitest';
import { readRichRtf, richRtf } from '../src/features/converter/richRtf';
import { defaultSetup, plainText } from '../src/features/writer/model';
import { textOperator, moveSpacing } from '../src/features/pdf/textOperator';
import { matchTables, mergeRows, type Side } from '../src/features/workbench/tableMerge';
import { translationChecks } from '../src/features/workbench/memory';
import { csvToTabs, incomingRows } from '../src/features/workbench/incoming';
it('keeps scoped RTF styles, paper geometry, alignment and hard breaks without private destinations', () => {
  const { body } = readRichRtf(
    '{\\rtf1\\ansi{\\headerf hidden}{\\v hidden}\\qc {\\b Bold {\\i\\fs26 both}}\\line plain\\par\\page\\pard End\\par}',
  );
  expect(plainText(body)).toBe('Bold both\nplain\n\nEnd\n');
  expect(body.content?.[0].content?.[1].marks).toEqual([
    { type: 'bold' },
    { type: 'italic' },
    { type: 'textStyle', attrs: { fontSize: '13pt' } },
  ]);
  expect(body.content?.[0].content?.[3].marks).toEqual([]);
  const data = richRtf(body, {
    ...defaultSetup,
    size: 'Letter',
    landscape: true,
    design: { left: 25.4, right: 13, columns: 2 },
  });
  const copy = readRichRtf(data);
  expect(copy.setup).toMatchObject({
    size: 'Letter',
    landscape: true,
    design: { left: 25.4, right: 13, columns: 2 },
  });
  expect(copy.body).toEqual(body);
});
it('retains literal escapes and unicode, ignoring fallback bytes and instructions', () => {
  const input = "{\\rtf1\\uc1\\u-10179?\\u-8704?\\u233\\'e9 {\\*\\fldinst PRIVATE}\\\\\\{ok\\}}";
  const { body } = readRichRtf(input);
  expect(plainText(body)).toBe('😀é \\{ok}\n');
  expect(plainText(readRichRtf(richRtf(body)).body)).toBe(plainText(body));
  expect(() => readRichRtf('{\\rtf1\\bin30 x}')).toThrow();
});
it('matches two key columns and requires a choice for each changed field', () => {
  const rows = [
    ['ID', 'Line', 'City', 'Cost'],
    ['1', 'a', 'York', '15'],
    ['1', 'b', 'Leeds', '0'],
  ];
  const result = matchTables(
    rows,
    1,
    0,
    'Line,ID,Cost,City\na,1,20,"Bath, UK"\nb,1,0,Leeds',
    1,
    true,
  );
  const picks = new Map<number, Side>([[2, 'Incoming']]);
  const decisions = new Map([[result[0].key, picks]]);
  expect(mergeRows(result, decisions).pending).toBe(1);
  picks.set(3, 'Current');
  expect(mergeRows(result, decisions)).toEqual({
    pending: 0,
    data: [['1', 'a', 'Bath, UK', '15'], rows[2]],
  });
  expect(rows[1][2]).toBe('York');
  expect(() => matchTables(rows, 1, 0, 'ID,Line,City,Cost\n1,,A,15', 1, true)).toThrow(/empty/);
});
it('parses quoted CSV without flattening embedded rows in recipes', () => {
  expect(incomingRows('A,B\r\n"a""b","one\r\ntwo"\r\n', true)).toEqual([
    ['A', 'B'],
    ['a"b', 'one\ntwo'],
  ]);
  expect(csvToTabs('A,B\n"23,45",x')).toEqual(['A\tB', '23,45\tx']);
  for (const data of ['"end', '"x"x,3', '"one\ntwo",1', 'x,y\nz'])
    expect(() => csvToTabs(data)).toThrow();
});
it('reads balanced PDF literal strings and preserves spacing within unchanged text', () => {
  expect(textOperator('[(Fee (net)) 0 ( \\(USD\\))] TJ')).toBe('Fee (net) (USD)');
  expect(textOperator('(Fee (net) Tj')).toBeUndefined();
  expect(textOperator('(Fee) (net) Tj')).toBeUndefined();
  expect(
    moveSpacing(
      [
        { at: 1, value: '15' },
        { at: 7, value: '10' },
      ],
      'file.pdf',
      'file.pdf',
      'files.pdf',
    ),
  ).toEqual([
    { at: 1, value: '15' },
    { at: 8, value: '10' },
  ]);
});
it('flags missing currency, email and formatting codes in a translated value', () => {
  const key = 'Send ₹25 to a@example.org %s';
  expect(translationChecks(key, key + '|Send $25 to b@example.org %d').result).toContain(
    'email addresses, currency symbols, format codes',
  );
});
it('delimits Unicode control words so other RTF readers retain the first digit of a price', () => {
  const text = '₹15 · €200 · தமிழ் 45';
  const encoded = richRtf({
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  });
  expect(encoded).toContain('\\u8377 ?15');
  expect(plainText(readRichRtf(encoded).body)).toBe(text + '\n');
});
it('refuses overlapping PDF spacing anchors that could repeat text', () => {
  expect(
    moveSpacing(
      [
        { at: 2, value: '10' },
        { at: 3, value: '15' },
      ],
      'aaaaa',
      'aaaaa',
      'aaa',
    ),
  ).toBeUndefined();
});
