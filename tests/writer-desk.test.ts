import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import { writerExtensions } from '../src/features/writer/extensions';
import {
  blankBody,
  paragraph,
  defaultSetup,
  readWriter,
  plainText,
  type WriterDocument,
} from '../src/features/writer/model';
import { unzipSync, strFromU8 } from 'fflate';
import { docxExport } from '../src/features/writer/docxExport';
import { ranges, tag, clearTag } from '../src/features/writer/desk/markup';
import { exportHtml } from '../src/features/writer/exportHtml';
import { fillFields } from '../src/features/writer/desk/merge';
import { presentation } from '../src/features/writer/desk/slides';
import { recipe } from '../src/features/writer/desk/recipes';
import { revisions, resolveRevision } from '../src/features/writer/desk/revisions';
import { paperDesign } from '../src/features/writer/desk/layout';
function doc(): WriterDocument {
  return {
    id: 'example',
    version: 1,
    name: 'Report',
    body: blankBody(),
    setup: {
      ...defaultSetup,
      design: { columns: 2, border: true, top: 12.7, left: 25.4, start: 4, lines: true },
    },
  };
}
async function parts(d: WriterDocument, review = false) {
  const blob = await docxExport(
    d,
    review ? { includeComments: true, protection: { type: 'readOnly' } } : {},
  );
  return unzipSync(new Uint8Array(await blob.arrayBuffer()));
}
describe('Writer advanced tools', () => {
  it('restores marked words and excludes private comments from normal output', async () => {
    const e = new Editor({ extensions: writerExtensions, content: '<p>Great design</p>' });
    e.commands.setTextSelection({ from: 1, to: 6 });
    tag(e, 'comment', 'Check this source');
    tag(e, 'bookmark', 'Lead');
    const d = doc();
    d.body = e.getJSON() as WriterDocument['body'];
    const reopened = readWriter(JSON.stringify(d));
    e.commands.setContent(reopened.body);
    const [note] = ranges(e, 'comment');
    expect(note.text).toBe('Great');
    expect(note.label).toBe('Check this source');
    expect(exportHtml(e)).not.toContain('Check this source');
    const data = await parts(d);
    expect(strFromU8(data['word/comments.xml'] ?? new Uint8Array())).not.toContain(
      'Check this source',
    );
    const withNotes = await parts(d, true);
    expect(strFromU8(withNotes['word/comments.xml'])).toContain('Check this source');
    expect(strFromU8(withNotes['word/settings.xml'])).toContain('readOnly');
    const main = strFromU8(withNotes['word/document.xml']);
    expect(main).toContain('w:commentRangeStart');
    expect(main).toContain('w:bookmarkStart');
    clearTag(e, 'comment', note.id);
    expect(ranges(e, 'comment')).toHaveLength(0);
    expect(e.getText()).toBe('Great design');
    e.destroy();
  });
  it('exports real custom section dimensions, page numbering and endnotes', async () => {
    const d = doc();
    d.body.content = [
      {
        type: 'paragraph',
        content: [{ type: 'note', attrs: { text: 'End source', number: 1, end: true } }],
      },
    ];
    const result = await parts(d);
    const xml = strFromU8(result['word/document.xml']);
    for (const item of [
      'w:top="720"',
      'w:left="1440"',
      'w:pgBorders',
      'w:num="2"',
      'w:start="4"',
      'w:endnoteReference',
      'w:lnNumType',
    ])
      expect(xml).toContain(item);
    expect(strFromU8(result['word/endnotes.xml'])).toContain('End source');
    expect(paperDesign({ ...defaultSetup, design: { top: -5, accent: 'bad' } }).top).toEqual(20);
  });
  it('accepts or rejects individual changes without discarding other edits', () => {
    const e = new Editor({
      extensions: writerExtensions,
      content: '<p>One blue tree in the park today.</p>',
    });
    const a = e.state.doc;
    e.commands.setContent('<p>One red tree in the park tonight.</p>');
    const b = e.state.doc;
    const edits = revisions(a, b);
    expect(edits.length).toBeGreaterThanOrEqual(2);
    expect(resolveRevision(a, b, edits[0], false).textContent).toContain(
      'blue tree in the park tonight',
    );
    expect(resolveRevision(a, b, edits[0], true).textContent).toContain(
      'red tree in the park today',
    );
    e.destroy();
  });
  it('merges Unicode as text, refusing unknown fields and preserving the original', () => {
    const letter = paragraph('Dear {{Name}}');
    const row = new Map([['Name', 'குமார் & <Sam>']]);
    expect(plainText(fillFields(letter, row))).toContain('குமார் & <Sam>');
    expect(plainText(letter)).toContain('{{Name}}');
    expect(() => fillFields(letter, new Map())).toThrow('Missing column');
  });
  it('builds actual editable slides and checks the automation allowlist', () => {
    const d = doc();
    d.body.content = [
      { ...paragraph('First'), type: 'heading' },
      paragraph('A'),
      { ...paragraph('Second'), type: 'heading' },
      paragraph('B'),
    ];
    const slides = presentation(d).slides;
    expect(slides.map((s) => s.items[1].text)).toEqual(['A', 'B']);
    expect(
      recipe(' work   work ! ', ['Trim spaces', 'Remove repeated words', 'Fix punctuation']),
    ).toBe('work!');
    expect(() => recipe('abc', ['Run script'])).toThrow();
  });
});
