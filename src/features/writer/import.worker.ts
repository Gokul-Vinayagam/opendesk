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
        return (
          file.name === 'word/_rels/document.xml.rels' ||
          /word\/(settings|document|styles|numbering|header\d+|footer\d+|comments|footnotes|endnotes)\.xml$/.test(
            file.name,
          )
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
        'Review headers and footers in Layout. Only simple shared running text can be imported.',
      );
    if (/<w:(drawing|pict|sdt|fldChar|commentRangeStart)\b/.test(xml))
      warnings.push(
        'Floating shapes, fields, controls, comments or unsupported drawing layouts may be simplified.',
      );
    const parts: Record<string, string> = {};
    let total = 0;
    for (const [path, bytes] of Object.entries(entries)) {
      if (!/^word\/((header|footer)\d+|settings)\.xml$/.test(path) || bytes.length > 100000)
        continue;
      total += bytes.length;
      if (total > 1000000) break;
      parts[path] = strFromU8(bytes);
    }
    const links = entries['word/_rels/document.xml.rels'];
    const result = await mammoth.convertToHtml(
      { arrayBuffer: data },
      { includeDefaultStyleMap: true },
    );
    self.postMessage({
      parts,
      relations: links && links.length <= 1000000 ? strFromU8(links) : '',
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
