import { it, expect } from 'vitest';
import { PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import { readCMap } from '../src/features/pdf/identityFont';
import { replaceContent } from '../src/features/pdf/replaceContent';

const code = `begincmap
/CMapName /Adobe-Identity-UCS def
/CMapType 2 def
1 begincodespacerange
<0000><ffff>
endcodespacerange
1 beginbfrange
<0001><0003><0041>
endbfrange
2 beginbfchar
<0004><03a9>
<0005><4E2D>
endbfchar
endcmap`;
it('accepts only unambiguous two-byte mappings with a bounded range', () => {
  expect([...readCMap(code).values()]).toEqual(['A', 'B', 'C', 'Ω', '中']);
  for (const bad of ['<0005><00410042>', '<0002><0041>', '<0005><zzzz>', '/Source usecmap'])
    expect(() => readCMap(code.replace('<0005><4E2D>', bad))).toThrow();
  expect(() => readCMap(code.replace('<0000>', '<00>'))).toThrow();
  expect(() => readCMap(code.replace('<0003>', '<FFFF>'))).toThrow();
});
async function sample(op: string, encoding = 'Identity-H') {
  const doc = await PDFDocument.create(),
    page = doc.addPage(),
    ctx = doc.context;
  const descendant = ctx.obj({
    Type: 'Font',
    Subtype: 'CIDFontType2',
    CIDToGIDMap: 'Identity',
    DW: 1000,
    W: [1, [500, 500, 600], 4, 5, 800],
    FontDescriptor: { FontFile2: ctx.register(ctx.flateStream('width-test-fixture')) },
  });
  const font = ctx.obj({
    Type: 'Font',
    Subtype: 'Type0',
    Encoding: encoding,
    DescendantFonts: [ctx.register(descendant)],
    ToUnicode: ctx.register(ctx.flateStream(code)),
  });
  page.node.setFontDictionary(PDFName.of('F0'), ctx.register(font));
  page.node.set(
    PDFName.of('Contents'),
    ctx.register(ctx.flateStream('BT /F0 14 Tf ' + op + ' ET')),
  );
  return (await doc.save()).slice().buffer;
}
const edit = (input: ArrayBuffer, find: string, text: string) =>
  replaceContent(input, { kind: 'text', find, text, page: 0 });
it('rewrites a horizontal CID run without shifting its spacing or changing its font', async () => {
  const data = await sample('[<00010004> -20 <00050002>] TJ');
  const doc = await PDFDocument.load(await edit(data, 'AΩ中B', 'B中ΩA'));
  const contents = doc.getPage(0).node.Contents()!;
  const stream = doc.context.lookup('asArray' in contents ? contents.asArray()[0] : contents);
  if (!(stream instanceof PDFRawStream)) throw Error();
  expect(new TextDecoder().decode(decodePDFRawStream(stream).decode())).toContain(
    '/F0 14 Tf\n[<00020005> -20 <00040001>] TJ',
  );
});
it('rejects unproven glyphs, excessive width, split codes and vertical fonts', async () => {
  const data = await sample('<00010003> Tj');
  await expect(edit(data, 'AC', 'B')).rejects.toThrow();
  await expect(edit(data, 'AC', 'CC')).rejects.toThrow(/wide/);
  await expect(edit(await sample('[<00> <010003>] TJ'), 'AC', 'A')).rejects.toThrow();
  await expect(edit(await sample('<00010003> Tj', 'Identity-V'), 'AC', 'A')).rejects.toThrow();
});
