import mammoth from 'mammoth/mammoth.browser';
import { unzipSync, strFromU8 } from 'fflate';
self.onmessage = async ({ data }: MessageEvent<ArrayBuffer>) => {
  try {
    let expanded = 0;
    let count = 0;
    const entries = unzipSync(new Uint8Array(data), {
      filter: (file) => {
        expanded += file.originalSize;
        count++;
        if (expanded > 80_000_000 || count > 4000)
          throw new Error(
            'This DOCX expands beyond the safe import limit (80 MB / 4,000 entries).',
          );
        if (file.originalSize > 40_000_000)
          throw new Error('A DOCX entry is too large to import safely.');
        return /word\/(document|styles|numbering|header\d+|footer\d+|comments|footnotes|endnotes)\.xml$/.test(
          file.name,
        );
      },
    });
    const xml = strFromU8(entries['word/document.xml'] ?? new Uint8Array());
    const warnings: string[] = [
      'DOCX import converts document structure; exact fonts, page layout and floating object placement may change. Review the imported copy.',
    ];
    if (/<w:(ins|del)\b/.test(xml))
      warnings.push(
        'Tracked revisions are imported as resolved text; revision history is not preserved.',
      );
    if (Object.keys(entries).some((key) => /header|footer/.test(key)))
      warnings.push(
        'Review headers and footers in Layout. Only simple single-section text can be imported.',
      );
    if (/<w:(drawing|pict|sdt|fldChar|commentRangeStart)\b/.test(xml))
      warnings.push(
        'Floating shapes, fields, controls, comments or unsupported drawing layouts may be simplified.',
      );
    function part(kind: string) {
      const parts = Object.entries(entries).filter(
        ([name]) => name.startsWith('word/' + kind) && name.endsWith('.xml'),
      );
      if (
        parts.length === 1 &&
        parts[0][1].length <= 100000 &&
        xml.includes('w:' + kind + 'Reference')
      )
        return strFromU8(parts[0][1]);
    }
    const result = await mammoth.convertToHtml(
      { arrayBuffer: data },
      { includeDefaultStyleMap: true },
    );
    self.postMessage({
      header: part('header'),
      footer: part('footer'),
      html: result.value,
      source: xml.length <= 2000000 ? xml : '',
      warnings: [...warnings, ...result.messages.map((m) => m.message)],
    });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : 'This DOCX could not be imported.',
    });
  }
};
