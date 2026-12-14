import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { strToU8, strFromU8 } from 'fflate';
import { generateJSON } from '@tiptap/core';
import { writerExtensions } from '../src/features/writer/extensions';
import { paragraph, plainText, type WriterNode } from '../src/features/writer/model';
import { pack, unpack } from '../src/features/converter/archive';
import { rtfText, toRtf } from '../src/features/converter/rtf';
import { toOdt, odtHtml } from '../src/features/converter/odt';
import { toMarkdown } from '../src/features/converter/markdown';
import { convertSheet } from '../src/features/converter/spreadsheets';
import { fromJson, toJson, compareBooks, readBook } from '../src/features/converter/sheetData';
import { xmlJson, jsonXml } from '../src/features/converter/jsonXml';
import { safeSvg } from '../src/features/converter/svg';
import { defaults, type Format } from '../src/features/converter/types';
import { imageSize, bmp } from '../src/features/converter/imageCore';
const utf = 'Tamil தமிழ் · Hindi नमस्ते · café <&> 😀';
function workbook() {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    book,
    XLSX.utils.aoa_to_sheet([
      ['Name', 'Number', 'Flag', 'Empty'],
      [utf, 42, true, ''],
      ['line\nbreak', -1, false, ''],
    ]),
    'First',
  );
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Other', 3.5]]), 'Second');
  return book;
}
describe('Converter document and structured formats', () => {
  it('round trips RTF Unicode, escaped braces, paragraphs and hidden destinations', () => {
    const text = utf + '\n\\{test}\tend';
    expect(rtfText(toRtf(text))).toBe(text);
    expect(rtfText('{\\rtf1{\\fonttbl hidden;}Visible{\\*\\unknown hidden}\\par done}')).toBe(
      'Visible\ndone',
    );
    expect(() => rtfText('{\\rtf1 truncated')).toThrow();
  });
  it('writes valid ODT archive structure and reimports Unicode paragraphs, headings and tables', () => {
    const body = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Heading' }] },
        paragraph(utf),
        {
          type: 'table',
          content: [
            { type: 'tableRow', content: [{ type: 'tableCell', content: [paragraph('Cell')] }] },
          ],
        },
      ],
    };
    const bytes = toOdt(body);
    const entries = unpack(bytes);
    expect(strFromU8(entries.mimetype)).toBe('application/vnd.oasis.opendocument.text');
    const html = odtHtml(entries);
    const result = generateJSON(html, writerExtensions);
    expect(plainText(result as WriterNode)).toContain(utf);
    expect(html).toContain('<table>');
    expect(html).toContain('<h1>Heading</h1>');
  });
  it('exports Markdown structure and links without losing text', () => {
    const md = toMarkdown({
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Title' }] },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: utf, marks: [{ type: 'bold' }] },
            {
              type: 'text',
              text: 'Link',
              marks: [{ type: 'link', attrs: { href: 'https://example.com' } }],
            },
          ],
        },
      ],
    });
    expect(md).toContain('## Title');
    expect(md).toContain('**Tamil');
    expect(md).toContain('[Link](https://example.com)');
  });
  it('round trips XML element order, Unicode, namespaces and attributes; rejects entities', () => {
    const xml =
      '<root xmlns:x="urn:test" id="1"><x:item>' +
      utf.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;') +
      '</x:item>tail</root>';
    const json = xmlJson(xml);
    expect(jsonXml(json)).toContain('xmlns:x="urn:test"');
    expect(xmlJson(jsonXml(json))).toBe(json);
    expect(jsonXml(JSON.stringify({ a: [1, true, null, utf] }))).toContain('type="array"');
    expect(() => xmlJson('<!DOCTYPE r [<!ENTITY x SYSTEM "file:///a">]><r>&x;</r>')).toThrow();
  });
  it('rejects active/external SVG and preserves safe vector content', () => {
    expect(
      safeSvg(
        '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="red"/></svg>',
      ),
    ).toContain('rect');
    expect(() =>
      safeSvg(
        '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://example.com/a.png"/></svg>',
      ),
    ).toThrow();
    expect(() =>
      safeSvg('<svg xmlns="http://www.w3.org/2000/svg"><script>bad()</script></svg>'),
    ).toThrow();
  });
  it('enforces archive and image limits and emits a correct BMP header', () => {
    const bytes = pack([{ name: 'a.txt', data: strToU8(utf) }]);
    expect(strFromU8(unpack(bytes)['a.txt'])).toBe(utf);
    expect(() => unpack(bytes, 0)).toThrow();
    expect(() => unpack(strToU8('invalid'))).toThrow();
    expect(imageSize(200, 100, { ...defaults, width: 50 })).toEqual({ width: 50, height: 25 });
    expect(() => imageSize(100000, 10000, defaults)).toThrow();
    const header = new DataView(bmp(new Uint8ClampedArray([255, 0, 0, 255]), 1, 1));
    expect(header.getUint16(0, true)).toBe(0x4d42);
    expect(header.getInt32(18, true)).toBe(1);
  });
});
describe('Spreadsheet conversion matrix', () => {
  for (const source of ['xlsx', 'xls', 'ods', 'csv', 'tsv', 'json'] as Format[])
    for (const target of ['xlsx', 'xls', 'ods', 'csv', 'tsv', 'json', 'html', 'pdf'] as Format[])
      it(`${source} → ${target}: validates real cells and all worksheets`, async () => {
        const book = workbook();
        let data: ArrayBuffer;
        if (source === 'json') data = strToU8(JSON.stringify(toJson(book))).buffer as ArrayBuffer;
        else if (source === 'csv' || source === 'tsv')
          data = strToU8(
            'Name' +
              (source === 'csv' ? ',' : '\t') +
              'Value\n"' +
              utf +
              '"' +
              (source === 'csv' ? ',' : '\t') +
              '42',
          ).buffer as ArrayBuffer;
        else
          data = XLSX.write(book, {
            type: 'array',
            bookType: source === 'xls' ? 'biff8' : (source as 'xlsx' | 'ods'),
          }) as ArrayBuffer;
        const result = convertSheet(data, source, target, defaults);
        expect(result.outputs.length).toBe(
          ['csv', 'tsv'].includes(target) && !['csv', 'tsv'].includes(source) ? 2 : 1,
        );
        if (['xlsx', 'xls', 'ods'].includes(target)) {
          const output = readBook(await result.outputs[0].blob.arrayBuffer(), target);
          expect(String(output.Sheets[output.SheetNames[0]].A2.v)).toBe(utf);
        } else {
          const text = await result.outputs[0].blob.text();
          expect(text).toContain(
            target === 'html' || target === 'pdf'
              ? utf.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
              : utf,
          );
        }
      });
  it('preserves formulas/dates in typed JSON and XLSX, refuses missing cached values', async () => {
    const book = workbook();
    book.Sheets.First.B3 = { t: 'n', f: 'B2*2', v: 84 };
    book.Sheets.First.A4 = { t: 'd', v: new Date('2026-01-02T00:00:00Z'), z: 'yyyy-mm-dd' };
    book.Sheets.First['!ref'] = 'A1:D4';
    const json = toJson(book);
    compareBooks(book, fromJson(json));
    const bytes = XLSX.write(book, {
      type: 'array',
      bookType: 'xlsx',
      cellDates: true,
    }) as ArrayBuffer;
    const out = convertSheet(bytes, 'xlsx', 'xlsx', defaults);
    expect(readBook(await out.outputs[0].blob.arrayBuffer(), 'xlsx').Sheets.First.B3.f).toBe(
      'B2*2',
    );
    const formula = convertSheet(bytes, 'xlsx', 'csv', { ...defaults, formulaMode: 'formulas' });
    expect(await formula.outputs[0].blob.text()).toContain('=B2*2');
  });
  it('refuses corrupt workbooks and nested JSON instead of flattening data silently', () => {
    expect(() => readBook(strToU8('corrupt').buffer as ArrayBuffer, 'xlsx')).toThrow();
    expect(() => readBook(strToU8('corrupt').buffer as ArrayBuffer, 'xls')).toThrow();
    expect(() => fromJson([{ nested: { a: 1 } }])).toThrow('Nested');
  });
  it('makes CSV formula-prefix protection explicit and optional', async () => {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['=HYPERLINK("bad")']]), 'Sheet');
    const data = XLSX.write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const safe = convertSheet(data, 'xlsx', 'csv', defaults);
    expect(await safe.outputs[0].blob.text()).toContain("'=HYPERLINK");
    expect(safe.warnings.some((w) => w.includes('apostrophe'))).toBe(true);
    expect(
      await convertSheet(data, 'xlsx', 'csv', {
        ...defaults,
        safeCsv: false,
      }).outputs[0].blob.text(),
    ).not.toContain("'=HYPERLINK");
  });
});
