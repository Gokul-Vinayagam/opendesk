import { expect, it } from 'vitest';
import { strToU8, strFromU8 } from 'fflate';
import { PDFDocument, PDFName, PDFRawStream, decodePDFRawStream, StandardFonts } from 'pdf-lib';
import { scan } from '../src/features/slides/scan';
import { selectChanges } from '../src/features/slides/selection';
import { patchSlide, type Source } from '../src/features/slides/preserve';
import { replaceContent, reviewReplacement } from '../src/features/pdf/replaceContent';
import { textOperator } from '../src/features/pdf/textOperator';

const signal = new AbortController().signal;
function word(raw: string): Source {
  return {
    format: 'docx',
    name: 'A.docx',
    paths: ['doc'],
    entries: {
      doc: strToU8(
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
          raw +
          '</w:document>',
      ),
    },
  };
}
const query = { find: 'New York', replacement: 'New Delhi', exact: false, join: true };
it('replaces across Word runs, preserves edges, and can revert one whole group', async () => {
  const source = word(
    '<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Visit New</w:t></w:r><w:r><w:rPr><w:i/></w:rPr><w:t> York next</w:t></w:r></w:p>',
  );
  const original = new Map([[0, new Map([[0, 'See NEW']])]]);
  const review = await scan(source, original, query, signal);
  expect(review.count).toBe(1);
  expect(review.hits[0].indices).toEqual([0, 1]);
  const xml = strFromU8(patchSlide(source.entries.doc, review.next.get(0)!, true));
  expect(xml).toContain('<w:b/></w:rPr><w:t>See New Delhi</w:t>');
  expect(xml).toContain('<w:i/></w:rPr><w:t xml:space="preserve"> next</w:t>');
  expect(selectChanges(review, new Set([0]))).toEqual(original);
  expect(strFromU8(source.entries.doc)).toContain('Visit New');
});
it('respects line breaks, field boundaries, hidden runs and paragraph boundaries', async () => {
  for (const separator of [
    '<w:r><w:br/></w:r>',
    '<w:bookmarkStart/>',
    '</w:p><w:p>',
    '<w:r><w:rPr><w:vanish/></w:rPr><w:t>invisible</w:t></w:r>',
    '<w:r><w:fldChar w:fldCharType="begin"/></w:r>',
  ]) {
    const source = word(
      '<w:p><w:r><w:t>New</w:t></w:r>' + separator + '<w:r><w:t> York</w:t></w:r></w:p>',
    );
    expect((await scan(source, new Map(), query, signal)).count).toBe(0);
  }
});
it('matches repeated PowerPoint phrases without losing styles or splitting Unicode words', async () => {
  const source: Source = {
    name: 'demo.pptx',
    paths: ['slide'],
    entries: {
      slide: strToU8(
        '<p:sld xmlns:p="urn:p" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:p><a:r><a:t>New</a:t></a:r><a:r><a:rPr i="1"/><a:t> York, New York! New Yorkதமிழ்</a:t></a:r></a:p></p:sld>',
      ),
    },
  };
  const review = await scan(source, new Map(), { ...query, whole: true }, signal);
  expect(review.count).toBe(2);
  expect(review.hits[0].after).toBe('New Delhi, New Delhi! New Yorkதமிழ்');
  expect(strFromU8(patchSlide(source.entries.slide, review.next.get(0)!))).toContain(
    '<a:rPr i="1"/><a:t>, New Delhi! New Yorkதமிழ்</a:t>',
  );
});
async function pdf() {
  const doc = await PDFDocument.create(),
    face = await doc.embedFont(StandardFonts.Helvetica);
  for (const op of ['[(AB) -12.5 (CD)] TJ', '(ABCD) Tj', '(OTHER) Tj', '(ABCD) Tj']) {
    const p = doc.addPage();
    p.node.setFontDictionary(PDFName.of('Text'), face.ref);
    p.node.set(
      PDFName.of('Contents'),
      doc.context.register(doc.context.flateStream('BT\n/Text 12 Tf\n' + op + '\nET')),
    );
  }
  return (await doc.save()).slice().buffer as ArrayBuffer;
}
const edit = {
  kind: 'text' as const,
  page: 0,
  pages: [0, 1, 2, 1],
  find: 'ABCD',
  text: 'IIII',
  all: true,
};
async function lines(bytes: ArrayBuffer) {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map((p) => {
    const contents = p.node.Contents()!;
    const stream = doc.context.lookup('asArray' in contents ? contents.asArray()[0] : contents);
    if (!(stream instanceof PDFRawStream)) throw Error();
    return new TextDecoder().decode(decodePDFRawStream(stream).decode()).split('\n')[2];
  });
}
it('preflights deduplicated PDF page ranges, retaining adjusted glyph positions and unselected pages', async () => {
  const input = await pdf();
  expect(await reviewReplacement(input, edit)).toContain('2 matches across 2 of 3');
  const output = await lines(await replaceContent(input, edit));
  expect(output[0]).toBe('[<4949> -12.5 <4949>] TJ');
  expect(textOperator(output[1])).toBe('IIII');
  expect(output.slice(2)).toEqual(['(OTHER) Tj', '(ABCD) Tj']);
  expect((await lines(input))[0]).toBe('[(AB) -12.5 (CD)] TJ');
});
it('rejects ambiguous edits, changed spacing lengths and invalid ranges without partial output', async () => {
  const input = await pdf();
  await expect(replaceContent(input, { ...edit, all: false })).rejects.toThrow('Multiple matches');
  await expect(replaceContent(input, { ...edit, pages: [1, 0], text: 'I' })).rejects.toThrow(
    /same number/,
  );
  await expect(reviewReplacement(input, { ...edit, pages: [4] })).rejects.toThrow('1–200');
  await expect(reviewReplacement(input, { ...edit, pages: [2] })).rejects.toThrow(/No matching/);
});
