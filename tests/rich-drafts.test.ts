import { it, expect } from 'vitest';
import { combine, revise, format, replaceRange, type Draft } from '../src/features/workbench/draft';
import { inverseEdit } from '../src/features/workbench/undoDraft';
import { flags, all } from '../src/features/workbench/rich/marks';
import {
  lines,
  writerBody,
  readBody,
  appendRich,
  passage,
} from '../src/features/workbench/rich/content';
import { offset, remap } from '../src/features/workbench/rich/selection';
import { sheet, outline, saveSnapshot } from '../src/features/workbench/rich/output';
import { getFile } from '../src/lib/storage';
import { readWriter } from '../src/features/writer/model';
const draft = (text: string) => combine([revise(combine(), text, 'Mira')]);
const toggle = (d: Draft, a: number, b: number, f: number) =>
  combine(d.edits, [format(d, a, b, f, 'Jay')]);
it('merges concurrent formatting and typing by Unicode character identity, regardless of delivery order', () => {
  const d = draft('🪶 tea');
  const bold = format(d, 2, 5, flags.bold, 'B'),
    italic = format(d, 0, 3, flags.italic, 'I'),
    prefix = revise(d, 'A 🪶 tea', 'A', true);
  const a = combine(d.edits, [bold, italic, prefix]);
  const b = combine([italic, ...d.edits, prefix, bold, bold]);
  expect(a).toEqual(b);
  expect(passage(a)).toEqual({ text: 'A 🪶 tea', bits: [0, 0, 2, 2, 3, 1, 1] });
  expect(remap(d, a, 3, 6)).toEqual([5, 8]);
  expect(offset(d.text, 3)).toBe(2);
  expect(() => offset(d.text, 1)).toThrow(/complete/);
});
it('preserves unrelated styles when clearing, undoing and restoring deleted text', () => {
  const a = toggle(draft('Blue car'), 0, 4, flags.bold);
  const b = toggle(a, 0, 8, flags.italic);
  const undo = inverseEdit(b, 1, 'A').undo;
  expect(passage(combine(b.edits, [undo])).bits).toEqual(Array(8).fill(flags.italic));
  const c = toggle(b, 0, 2, all);
  expect(() => inverseEdit(c, 1, 'A')).toThrow(/overlap/);
  expect(() => inverseEdit(c, 0, 'A')).toThrow(/overlap/);
  const d = combine(c.edits, [replaceRange(c, 2, 4, '', 'A')]);
  const restored = combine(d.edits, [inverseEdit(d, 4, 'A').undo]);
  expect(passage(restored)).toEqual(passage(c));
});
it('changes the correct repeated occurrence and inherits common marks for typing only', () => {
  const d = toggle(draft('yes yes'), 4, 7, flags.underline);
  const result = combine(d.edits, [replaceRange(d, 4, 7, 'YES', 'M')]);
  expect(result.text).toBe('yes YES');
  expect(passage(result).bits.slice(4)).toEqual([4, 4, 4]);
  const next = combine(d.edits, [revise(d, 'yes yes!\nX', 'A', true)]);
  expect(passage(next).bits.slice(-3)).toEqual([4, 0, 0]);
  const same = toggle(draft('aaa'), 0, 1, flags.bold);
  const deletion = revise(same, 'aa', 'A', true, 0);
  expect(deletion.remove[0][1]).toBe(0);
});
it('rejects malformed peer styles, excessive ranges and conflicting histories', () => {
  const d = draft('price');
  const edit = format(d, 0, 3, flags.bold, 'B');
  const id = d.edits[0].id;
  for (const span of [
    [id, 2, 5, 1, 1],
    [id, -1, 2, 1, 1],
    [id, 1, 1, 1, 2],
    [id, 0, 1, 0, 0],
    ['missing', 0, 1, 1, 1],
    [id, 0, 1, 64, 64],
  ])
    expect(() => combine(d.edits, [{ ...edit, styles: [span] as typeof edit.styles }])).toThrow();
  expect(() => combine(d.edits, [edit, { ...edit, styles: [[id, 0, 3, 1, 0]] }])).toThrow();
  expect(() => combine(d.edits, [{ ...edit, text: 'extra' }])).toThrow();
});
it('keeps heading boundaries and rich styles in a Writer snapshot without sending comments', async () => {
  const input = readBody({
    type: 'doc',
    content: [
      { type: 'heading', content: [{ type: 'text', text: 'Title' }] },
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'அ',
            marks: [{ type: 'bold' }, { type: 'comment', attrs: { text: 'hidden' } }],
          },
          { type: 'text', text: ' and B', marks: [{ type: 'highlight' }] },
        ],
      },
    ],
  });
  const base = combine([appendRich(combine(), input, 'Jay')]);
  expect(passage(base)).toEqual(input);
  const body = writerBody(lines(passage(base)));
  expect(body.content?.[0].type).toBe('heading');
  expect(body.content?.[1].content?.[0].marks).toEqual([{ type: 'bold' }]);
  const file = await saveSnapshot(base, 'Writer', 'Review', new AbortController().signal, () => {});
  const doc = readWriter(await (await getFile(file.id))!.blob.text());
  expect(doc.id).toBe(file.id);
  expect(doc.body).toEqual(body);
  expect(readBody(body)).toEqual(input);
});
it('creates editable slides from headings and retains inline styles without losing body text', async () => {
  let d = toggle(draft('Intro\nOne\nNext\nTwo'), 0, 0, flags.heading);
  d = toggle(d, 10, 10, flags.heading);
  d = toggle(d, 6, 9, flags.italic);
  const out = await outline(lines(passage(d)), 'Meeting');
  expect(out.slides.map((s) => s.name)).toEqual(['Intro', 'Next']);
  expect(out.slides[0].items[1].runs?.[0]).toMatchObject({ text: 'One', italic: true });
  expect(out.slides[1].items[1].text).toBe('Two');
});
it('keeps tabular values literal and only applies styles spanning a whole cell', async () => {
  let d = toggle(draft('City\t=1+2\nGoa\t001'), 0, 4, flags.bold);
  d = toggle(d, 10, 11, flags.underline);
  const b = await sheet(d, 'Table');
  expect(b.sheets[0].cells).toMatchObject({
    A1: { input: "'City", style: { bold: true } },
    B1: { input: "'=1+2" },
    A2: { style: { underline: false } },
    B2: { input: "'001" },
  });
});
