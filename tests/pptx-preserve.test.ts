import { pairedParts } from '../src/features/workbench/review/office';
import { powerpointSource } from '../src/features/slides/preserve';
import { it, expect } from 'vitest';
import { strToU8, strFromU8 } from 'fflate';
import { pptxSlides } from '../src/features/converter/pptx';
import { patchSlide } from '../src/features/slides/preserve';
const ns = 'xmlns:p="urn:p" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"';
const shape = (ph: string, geom: string, text = '') =>
  `<p:sp><p:nvSpPr><p:nvPr><p:ph ${ph}/></p:nvPr></p:nvSpPr><p:spPr>${geom}</p:spPr><p:txBody><a:p><a:r><a:t>${text}</a:t></a:r></a:p></p:txBody></p:sp>`;
const slide = (shapes: string) =>
  strToU8(`<p:sld ${ns}><p:cSld><p:spTree>${shapes}</p:spTree></p:cSld></p:sld>`);
const rel = (type: string, path: string) =>
  strToU8(
    `<Relationships><Relationship Id="rId1" Type="urn:/${type}" Target="${path}"/></Relationships>`,
  );
const geom = '<a:xfrm><a:off x="952500" y="381000"/><a:ext cx="1905000" cy="476250"/></a:xfrm>';
function read(content: string, layout: string, master = '') {
  return pptxSlides(
    {
      'ppt/presentation.xml': strToU8('<root xmlns:r="urn:r"><sldId r:id="rId1"/></root>'),
      'ppt/_rels/presentation.xml.rels': rel('slide', 'slides/slide20.xml'),
      'ppt/slides/slide20.xml': slide(content),
      'ppt/slides/_rels/slide20.xml.rels': rel('slideLayout', '../slideLayouts/layout.xml'),
      'ppt/slideLayouts/layout.xml': slide(layout),
      'ppt/slideLayouts/_rels/layout.xml.rels': rel('slideMaster', '../slideMasters/master.xml'),
      'ppt/slideMasters/master.xml': slide(master),
    },
    true,
  )[0];
}
it('matches slide placeholders by index despite omitted types, then inherits master bounds by role', () => {
  const result = read(
    shape('idx="4"', '', 'Title'),
    shape('type="ctrTitle" idx="4"', ''),
    shape('type="title"', geom),
  );
  expect(result.unsupported).toEqual([]);
  expect(result.items[0]).toMatchObject({ x: 100, y: 40, width: 200, height: 50, text: 'Title' });
});
it('combines local offsets with inherited size and handles default index zero', () => {
  const result = read(
    shape('type="title"', '<a:xfrm><a:off x="0" y="0"/></a:xfrm>', 'First'),
    shape('idx="0" type="title"', geom),
  );
  expect(result.items[0]).toMatchObject({ x: 0, y: 0, width: 200, height: 50, text: 'First' });
});
it('skips only empty prompts and refuses ambiguous content placement', () => {
  expect(read(shape('idx="9"', ''), '').unsupported).toEqual([]);
  expect(read(shape('idx="9"', '', 'Keep me'), '').unsupported).toContain(
    'unresolved placeholder position',
  );
  expect(
    read(shape('idx="9"', '', 'Keep me'), shape('idx="9"', geom).repeat(2)).unsupported,
  ).toContain('unresolved placeholder position');
});
it('preserves other runs, relationships, comments, fields and XML around a Unicode edit', () => {
  const raw = `<p:sld ${ns}><!--<a:t>ignored</a:t>--><a:r><a:rPr b="1"/><a:t xml:space="preserve">Old</a:t></a:r><a:fld><a:t>1</a:t></a:fld><a:r><a:t>Old</a:t></a:r></p:sld>`;
  const input = strToU8(raw);
  expect(strFromU8(patchSlide(input, new Map([[0, ' தமிழ் & <test> ']])))).toBe(
    raw.replace('Old', ' தமிழ் &amp; &lt;test&gt; '),
  );
  expect(strFromU8(input)).toEqual(raw);
  expect(() => patchSlide(input, new Map([[1, 'field']]))).toThrow();
  expect(() => patchSlide(input, new Map([[2, 'a\nb']]))).toThrow();
});
it('resolves title formatting through layout and master even for local geometry', () => {
  const heading = shape('idx="0"', geom, 'Interaction Design for AI System');
  const layout = shape('type="ctrTitle"', '', '').replace(
    '<p:txBody>',
    '<p:txBody><a:bodyPr anchor="b"/><a:lstStyle><a:lvl1pPr algn="ctr"><a:defRPr sz="5400"/></a:lvl1pPr></a:lstStyle>',
  );
  const master =
    shape('type="title"', geom) +
    '<p:txStyles><p:titleStyle><a:lvl1pPr algn="l"><a:defRPr sz="3200" i="1"><a:solidFill><a:srgbClr val="144377"/></a:solidFill></a:defRPr></a:lvl1pPr></p:titleStyle></p:txStyles>';
  expect(read(heading, layout, master).items[0]).toMatchObject({
    align: 'center',
    vertical: 'bottom',
    fontSize: 72,
    italic: true,
    color: '#144377',
    fill: 'transparent',
  });
  expect(
    read(heading.replace('<a:r>', '<a:pPr algn="r"/><a:r><a:rPr sz="2400" i="0"/>'), layout, master)
      .items[0],
  ).toMatchObject({ fontSize: 32, italic: false, align: 'right' });
});

it('matches moved presentation slides by persistent IDs and leaves deleted slides alone', () => {
  function source(ids: number[]) {
    const entries: Record<string, Uint8Array> = {
      '[Content_Types].xml': strToU8(
        '<Types><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/></Types>',
      ),
      'ppt/presentation.xml': strToU8(
        '<presentation xmlns:r="urn:test/relationships"><sldIdLst>' +
          ids.map((id, i) => '<sldId id="' + id + '" r:id="ref' + i + '"/>').join('') +
          '</sldIdLst></presentation>',
      ),
      'ppt/_rels/presentation.xml.rels': strToU8(
        '<Relationships>' +
          ids
            .map(
              (_, i) =>
                '<Relationship Id="ref' +
                i +
                '" Type="urn:/slide" Target="slides/page' +
                i +
                '.xml"/>',
            )
            .join('') +
          '</Relationships>',
      ),
    };
    ids.forEach((id, i) => {
      entries['ppt/slides/page' + i + '.xml'] = slide(String(id));
    });
    return powerpointSource(entries, 'Deck.pptx');
  }
  expect(pairedParts(source([256, 257, 258]), source([259, 258, 256]))).toEqual([2, undefined, 1]);
});
