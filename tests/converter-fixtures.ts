import { zipSync, strToU8 } from 'fflate';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import { toOdt } from '../src/features/converter/odt';
import { toRtf } from '../src/features/converter/rtf';
import { defaultSetup, paragraph } from '../src/features/writer/model';
export const phrase = 'Converter தமிழ் नमस्ते café 😀 98765';
export async function documentFixtures() {
  const body = {
    type: 'doc',
    content: [
      {
        type: 'heading',
        attrs: { level: 1 },
        content: [{ type: 'text', text: 'Original heading' }],
      },
      paragraph(phrase),
    ],
  };
  return {
    txt: Buffer.from(phrase),
    html: Buffer.from('<h1>Original heading</h1><p>' + phrase + '</p>'),
    md: Buffer.from('# Original heading\n\n' + phrase),
    rtf: Buffer.from(toRtf(phrase)),
    odt: Buffer.from(toOdt(body)),
    opendoc: Buffer.from(
      JSON.stringify({ version: 1, id: 'fixture', name: 'Original', body, setup: defaultSetup }),
    ),
    docx: await Packer.toBuffer(
      new Document({
        sections: [
          { children: [new Paragraph({ children: [new TextRun({ text: phrase, bold: true })] })] },
        ],
      }),
    ),
  };
}
export function presentationFixtures() {
  const pptx = zipSync({
    '[Content_Types].xml': strToU8(
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>',
    ),
    'ppt/presentation.xml': strToU8(
      '<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst><p:sldSz cx="9144000" cy="6858000"/></p:presentation>',
    ),
    'ppt/_rels/presentation.xml.rels': strToU8(
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/></Relationships>',
    ),
    'ppt/slides/slide1.xml': strToU8(
      '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:spPr><a:xfrm><a:off x="400000" y="400000"/><a:ext cx="8000000" cy="2000000"/></a:xfrm><a:prstGeom prst="rect"/></p:spPr><p:txBody><a:p><a:r><a:rPr sz="1800"/><a:t>Slide text 13579</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>',
    ),
  });
  const odp = zipSync({
    mimetype: strToU8('application/vnd.oasis.opendocument.presentation'),
    'content.xml': strToU8(
      '<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"><office:body><office:presentation><draw:page draw:name="First slide"><draw:frame svg:x="1cm" svg:y="1cm" svg:width="20cm" svg:height="5cm"><draw:text-box><text:p>Slide text 13579</text:p></draw:text-box></draw:frame></draw:page></office:presentation></office:body></office:document-content>',
    ),
  });
  return { pptx: Buffer.from(pptx), odp: Buffer.from(odp) };
}
