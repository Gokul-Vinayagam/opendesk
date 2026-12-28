import { describe, it, expect } from 'vitest';
import { Editor } from '@tiptap/core';
import { unzipSync, strFromU8 } from 'fflate';
import { writerExtensions } from '../src/features/writer/extensions';
import { safeHtml } from '../src/features/writer/sanitize';
import {
  newWriter,
  readWriter,
  saveWriter,
  plainText,
  defaultSetup,
  type WriterDocument,
} from '../src/features/writer/model';
import { getFile } from '../src/lib/storage';
import { pageSlices } from '../src/features/writer/pagination';
import { docxExport } from '../src/features/writer/docxExport';
import { matches } from '../src/features/writer/inspect';
import { templates } from '../src/features/writer/templates';
import { exportHtml } from '../src/features/writer/exportHtml';
describe('Writer native documents and exports', () => {
  it('persists rich documents without overwriting copied originals', async () => {
    const doc = await newWriter('Report', templates[4].body);
    const saved = await getFile(doc.id);
    expect(saved).toBeDefined();
    expect(readWriter(await saved!.blob.text()).body).toEqual(doc.body);
    const copy = await newWriter('Copy', doc.body);
    await saveWriter({ ...copy, name: 'Renamed' });
    expect(readWriter(await (await getFile(doc.id))!.blob.text()).name).toBe('Report');
    expect(copy.id).not.toBe(doc.id);
  });
  it('rejects remote assets, malformed setup and unsafe native content', () => {
    const doc: WriterDocument = {
      version: 1,
      id: 'x',
      name: 'test',
      setup: defaultSetup,
      body: {
        type: 'doc',
        content: [{ type: 'image', attrs: { src: 'https://example.com/track.png' } }],
      },
    };
    expect(() => readWriter(JSON.stringify(doc))).toThrow('unsafe');
    expect(() => readWriter('{}')).toThrow();
  });
  it('sanitizes scripts, external images and CSS resource requests', () => {
    const html = safeHtml(
      '<script>alert(1)</script><img src="https://example.com/pixel"><p onclick="bad()" style="background-image:url(https://example.com/x);color:red">Safe</p><a href="javascript:bad()">Link</a>',
    );
    expect(html).not.toMatch(/<script|onclick|src=|javascript:|url\(/);
    expect(html).toContain('Safe');
    expect(html).toContain('color: red');
  });
  it('finds text across formatting and replaces without flattening surrounding content', () => {
    const editor = new Editor({
      extensions: writerExtensions,
      content: '<p>Hello <strong>world</strong> and world</p>',
    });
    const results = matches(editor, 'world');
    expect(results).toHaveLength(2);
    for (const m of results.reverse())
      editor.commands.insertContentAt({ from: m.from, to: m.to }, 'desk');
    expect(editor.getText()).toBe('Hello desk and desk');
    editor.destroy();
  });
  it('paginates at explicit breaks and safe boundaries and limits huge exports', () => {
    expect(pageSlices(1800, 800, [700, 1500], [1000])).toEqual([
      { start: 0, end: 700 },
      { start: 700, end: 1000 },
      { start: 1000, end: 1800 },
    ]);
    expect(() => pageSlices(121000, 800, [], [])).toThrow('150 pages');
  });
  it('exports valid DOCX sections, formatting, tables, headers and footnotes', async () => {
    const doc: WriterDocument = {
      version: 1,
      id: 'test',
      name: 'Export',
      setup: { ...defaultSetup, header: 'Confidential', footer: 'Footer', landscape: true },
      body: {
        type: 'doc',
        content: [
          {
            type: 'heading',
            attrs: { level: 1 },
            content: [{ type: 'text', text: 'Heading', marks: [{ type: 'bold' }] }],
          },
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'Text',
                marks: [
                  { type: 'underline' },
                  { type: 'textStyle', attrs: { fontSize: '24px', color: '#123456' } },
                ],
              },
              { type: 'note', attrs: { number: 1, text: 'Source note' } },
            ],
          },
          templates[7].body.content!.find((n) => n.type === 'table')!,
          { type: 'sectionBreak' },
          { type: 'paragraph', content: [{ type: 'text', text: 'Second section' }] },
        ],
      },
    };
    const blob = await docxExport(doc);
    const zip = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    const xml = strFromU8(zip['word/document.xml']);
    expect(xml).toContain('Heading');
    expect(xml).toContain('<w:tbl>');
    expect(xml).toContain('w:val="123456"');
    expect(xml).toContain('w:val="36"');
    expect(xml.match(/<w:sectPr>/g)).toHaveLength(2);
    expect(strFromU8(zip['word/footnotes.xml'])).toContain('Source note');
    expect(strFromU8(zip['word/header1.xml'])).toContain('Confidential');
  });
  it('includes visible endnotes in HTML/PDF input and valid original templates', () => {
    const editor = new Editor({
      extensions: writerExtensions,
      content: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'Quote' },
              { type: 'note', attrs: { text: '<source>', number: 1 } },
            ],
          },
        ],
      },
    });
    expect(exportHtml(editor)).toContain('&lt;source&gt;');
    for (const t of templates) {
      editor.commands.setContent(t.body);
      expect(plainText(editor.getJSON())).not.toBe('');
    }
    editor.destroy();
  });
});
