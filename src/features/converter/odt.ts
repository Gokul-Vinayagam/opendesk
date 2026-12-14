import { strFromU8 } from 'fflate';
import { xmlDocument, descendants, attribute, escapeXml as esc } from './xml';
import { odtZip } from './archive';
import { attr, plainText, type WriterNode } from '../writer/model';
export function odtHtml(entries: Record<string, Uint8Array>): string {
  if (
    !entries['content.xml'] ||
    strFromU8(entries.mimetype ?? new Uint8Array()) !== 'application/vnd.oasis.opendocument.text'
  )
    throw new Error('This is not a supported ODT document.');
  const doc = xmlDocument(strFromU8(entries['content.xml']));
  const body = descendants(doc, 'text')[0];
  if (!body) throw new Error('ODT text body is missing.');
  const render = (node: Node): string => {
    if (node.nodeType === 3) return esc(node.textContent ?? '');
    if (!(node instanceof Element)) return '';
    const name = node.localName;
    const inner = () => Array.from(node.childNodes).map(render).join('');
    if (['annotation', 'tracked-changes', 'forms', 'scripts'].includes(name)) return '';
    if (name === 'image') {
      const path = attribute(node, 'href').replace(/^.\//, '');
      const data = entries[path];
      if (!data) return '[External image omitted]';
      if (data.byteLength > 8_000_000)
        throw new Error('An ODT embedded image exceeds the 8 MB image limit.');
      const type = /\.jpe?g$/i.test(path)
        ? 'image/jpeg'
        : /\.png$/i.test(path)
          ? 'image/png'
          : null;
      if (!type) return '[Unsupported image omitted]';
      let binary = '';
      for (const byte of data) binary += String.fromCharCode(byte);
      return '<img src="data:' + type + ';base64,' + btoa(binary) + '">';
    }
    if (name === 'h') {
      const level = Math.max(1, Math.min(6, Number(attribute(node, 'outline-level')) || 1));
      return '<h' + level + '>' + inner() + '</h' + level + '>';
    }
    if (name === 'p') return '<p>' + inner() + '</p>';
    if (name === 's') return ' '.repeat(Math.min(100, Number(attribute(node, 'c')) || 1));
    if (name === 'tab') return '\t';
    if (name === 'line-break') return '<br>';
    if (name === 'list') return '<ul>' + inner() + '</ul>';
    if (name === 'list-item') return '<li>' + inner() + '</li>';
    if (name === 'a') return '<a href="' + esc(attribute(node, 'href')) + '">' + inner() + '</a>';
    if (name === 'table') return '<table>' + inner() + '</table>';
    if (name === 'table-row') return '<tr>' + inner() + '</tr>';
    if (name === 'covered-table-cell') return '';
    if (name === 'table-cell') {
      const repeat = Number(attribute(node, 'number-columns-repeated')) || 1;
      if (repeat > 1000) throw new Error('ODT table repetition exceeds the safe limit.');
      return (
        '<td colspan="' +
        (Number(attribute(node, 'number-columns-spanned')) || 1) +
        '" rowspan="' +
        (Number(attribute(node, 'number-rows-spanned')) || 1) +
        '">' +
        inner() +
        '</td>'
      ).repeat(repeat);
    }
    return inner();
  };
  return render(body);
}
export function toOdt(body: WriterNode): Uint8Array {
  const images: { name: string; data: Uint8Array; type: string }[] = [];
  let tableId = 0;
  const render = (n: WriterNode): string => {
    const inner = () => n.content?.map(render).join('') ?? '';
    switch (n.type) {
      case 'text': {
        let text = esc(n.text ?? '')
          .replaceAll('\t', '<text:tab/>')
          .replaceAll('\n', '<text:line-break/>');
        const bold = n.marks?.some((m) => m.type === 'bold'),
          italic = n.marks?.some((m) => m.type === 'italic');
        if (bold || italic)
          text =
            '<text:span text:style-name="' +
            (bold && italic ? 'BI' : bold ? 'B' : 'I') +
            '">' +
            text +
            '</text:span>';
        const link = n.marks?.find((m) => m.type === 'link');
        return link
          ? '<text:a xlink:href="' +
              esc(String(link.attrs?.href)) +
              '" xlink:type="simple">' +
              text +
              '</text:a>'
          : text;
      }
      case 'paragraph':
        return '<text:p>' + inner() + '</text:p>';
      case 'heading':
        return (
          '<text:h text:outline-level="' +
          (Number(n.attrs?.level) || 1) +
          '">' +
          inner() +
          '</text:h>'
        );
      case 'hardBreak':
        return '<text:line-break/>';
      case 'bulletList':
      case 'orderedList':
        return '<text:list>' + inner() + '</text:list>';
      case 'listItem':
        return '<text:list-item>' + inner() + '</text:list-item>';
      case 'table':
        return '<table:table table:name="Table' + ++tableId + '">' + inner() + '</table:table>';
      case 'tableRow':
        return '<table:table-row>' + inner() + '</table:table-row>';
      case 'tableHeader':
      case 'tableCell':
        if (Number(n.attrs?.colspan || 1) > 1 || Number(n.attrs?.rowspan || 1) > 1)
          throw new Error('ODT export cannot preserve merged cells yet. Choose DOCX or HTML.');
        return '<table:table-cell office:value-type="string">' + inner() + '</table:table-cell>';
      case 'image': {
        const match = /^data:(image\/(png|jpeg));base64,(.+)$/s.exec(attr(n, 'src'));
        if (!match) throw new Error('ODT export currently requires PNG or JPEG embedded images.');
        const data = Uint8Array.from(atob(match[3]), (c) => c.charCodeAt(0));
        const name = 'Pictures/image' + images.length + (match[2] === 'png' ? '.png' : '.jpg');
        images.push({ name, data, type: match[1] });
        return (
          '<text:p><draw:frame text:anchor-type="as-char" svg:width="' +
          ((Number(n.attrs?.width) || 400) / 96) * 2.54 +
          'cm" svg:height="' +
          ((Number(n.attrs?.height) || 200) / 96) * 2.54 +
          'cm"><draw:image xlink:href="' +
          name +
          '" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame></text:p>'
        );
      }
      case 'note':
        return '<text:span>[' + esc(attr(n, 'text')) + ']</text:span>';
      case 'shape':
        throw new Error('ODT export of shapes is not supported. Choose DOCX or PDF.');
      case 'contents':
        return '<text:p>' + esc(((n.attrs?.entries as string[]) ?? []).join('\n')) + '</text:p>';
      case 'codeBlock':
        return '<text:p>' + esc(plainText(n)) + '</text:p>';
      default:
        return inner();
    }
  };
  const xml =
    '<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.2"><office:automatic-styles>' +
    ['B', 'I', 'BI']
      .map(
        (s) =>
          '<style:style style:name="' +
          s +
          '" style:family="text"><style:text-properties ' +
          (s.includes('B') ? 'fo:font-weight="bold" ' : '') +
          (s.includes('I') ? 'fo:font-style="italic"' : '') +
          '/></style:style>',
      )
      .join('') +
    '</office:automatic-styles><office:body><office:text>' +
    render(body) +
    '</office:text></office:body></office:document-content>';
  return odtZip(xml, images);
}
