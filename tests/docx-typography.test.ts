import { expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { directFormatting } from '../src/features/writer/directFormatting';
import { docxExport } from '../src/features/writer/docxExport';
import { defaultSetup, paragraph, plainText, type WriterNode } from '../src/features/writer/model';
const wrap = (inside: string) =>
  '<w:document xmlns:w="urn:word"><w:body>' + inside + '</w:body></w:document>';
it('recovers direct formatting across split and joined runs without losing links or text', () => {
  const body: WriterNode = {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'A',
            marks: [{ type: 'link', attrs: { href: 'https://example.com' } }],
          },
          { type: 'text', text: 'Bதமிழ்' },
        ],
      },
    ],
  };
  const xml = wrap(
    '<w:p><w:pPr><w:jc w:val="both"/><w:spacing w:line="360"/></w:pPr><w:r><w:rPr><w:u w:val="single"/><w:sz w:val="25"/></w:rPr><w:t>AB</w:t></w:r><w:r><w:rPr><w:highlight w:val="yellow"/></w:rPr><w:t>தமிழ்</w:t></w:r></w:p>',
  );
  const restored = directFormatting(xml, body);
  expect(plainText(restored)).toBe(plainText(body));
  const p = restored.content![0];
  expect(p.attrs).toMatchObject({ textAlign: 'justify', lineHeight: '1.5' });
  expect(p.content![0].marks).toContainEqual(body.content![0].content![0].marks![0]);
  expect(p.content![1].marks).toContainEqual({ type: 'textStyle', attrs: { fontSize: '12.5pt' } });
  expect(p.content![1].marks).toContainEqual({ type: 'underline' });
  expect(p.content![2].marks).toContainEqual({ type: 'highlight', attrs: { color: '#FFFF00' } });
});
it('round-trips supported paragraph and text properties through real Word XML', async () => {
  const p = paragraph('Styled');
  p.attrs = { shade: '#BBDDFF', textAlign: 'center', indent: 2, lineHeight: '2' };
  p.content![0].marks = [
    { type: 'textStyle', attrs: { color: '#114422', fontSize: '16pt', fontFamily: 'Georgia' } },
    { type: 'highlight', attrs: { color: '#FFCDAB' } },
  ];
  const blob = await docxExport({
    version: 1,
    id: 'test',
    name: 'Document',
    body: { type: 'doc', content: [p] },
    setup: defaultSetup,
  });
  const xml = strFromU8(unzipSync(new Uint8Array(await blob.arrayBuffer()))['word/document.xml']);
  const result = directFormatting(xml, { type: 'doc', content: [paragraph('Styled')] });
  expect(result.content![0].attrs).toMatchObject(p.attrs);
  expect(result.content![0].content![0].marks).toEqual(expect.arrayContaining(p.content![0].marks));
});
it('rejects unsafe styles, unsupported fields and ambiguous paragraph alignment', () => {
  const body = { type: 'doc', content: [paragraph('A')] };
  const p =
    '<w:p><w:r><w:rPr><w:rFonts w:ascii="Arial; background:red"/><w:color w:val="bad"/><w:sz w:val="Infinity"/></w:rPr><w:t>A</w:t></w:r></w:p>';
  expect(directFormatting(wrap(p), body).content![0].content![0].marks).toEqual([]);
  expect(directFormatting(wrap(p + p), body)).toBe(body);
  expect(directFormatting(wrap(p.replace('>A<', '>B<')), body)).toBe(body);
  expect(directFormatting(wrap('<w:del>' + p + '</w:del>'), body)).toBe(body);
});
it('applies solid cell fills only when cell positions and paragraph ownership agree', () => {
  const xml = wrap(
    '<w:tbl><w:tr><w:tc><w:tcPr><w:shd w:fill="CCEEFF"/></w:tcPr><w:p><w:r><w:t>A</w:t></w:r></w:p></w:tc><w:tc><w:p/></w:tc></w:tr></w:tbl>',
  );
  const cell = (text: string) => ({ type: 'tableCell', content: [paragraph(text)] });
  const body = { type: 'doc', content: [cell('A'), cell('')] };
  expect(directFormatting(xml, body).content![0].attrs?.backgroundColor).toBe('#CCEEFF');
  expect(
    directFormatting(xml, { ...body, content: body.content.slice().reverse() }).content![0].attrs,
  ).toBeUndefined();
});
