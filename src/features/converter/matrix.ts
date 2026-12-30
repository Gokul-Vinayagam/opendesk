import { formats, type Format } from './types';
export const documents: Format[] = ['docx', 'odt', 'rtf', 'txt', 'html', 'md', 'opendoc'];
export const sheets: Format[] = ['xlsx', 'xls', 'csv', 'tsv', 'ods'];
export const pictures: Format[] = ['png', 'jpg', 'webp', 'svg', 'bmp', 'tiff'];
export function targets(source: Format | 'unknown'): Format[] {
  if (documents.includes(source as Format))
    return ['docx', 'odt', 'rtf', 'txt', 'html', 'md', 'pdf', 'zip'];
  if (sheets.includes(source as Format))
    return ['xlsx', 'xls', 'ods', 'csv', 'tsv', 'json', 'html', 'pdf', 'zip'];
  if (pictures.includes(source as Format)) return ['png', 'jpg', 'webp', 'bmp', 'pdf', 'zip'];
  if (source === 'pdf') return ['txt', 'html', 'md', 'png', 'jpg', 'webp', 'zip'];
  if (source === 'pptx' || source === 'odp') return ['txt', 'json', 'pdf', 'png', 'jpg', 'zip'];
  if (source === 'json') return ['xml', 'xlsx', 'xls', 'ods', 'csv', 'tsv', 'html', 'pdf', 'zip'];
  if (source === 'xml') return ['json', 'zip'];
  if (source === 'zip') return ['zip'];
  return ['zip'];
}
export function detect(name: string): Format | 'unknown' {
  const ext = name.split('.').pop()?.toLowerCase();
  const aliases: Record<string, Format> = { jpeg: 'jpg', htm: 'html', markdown: 'md', tif: 'tiff' };
  return aliases[ext ?? ''] ?? (formats.includes(ext as Format) ? (ext as Format) : 'unknown');
}
export function limitation(source: Format | 'unknown', target: Format) {
  if (source === 'doc')
    return 'Legacy binary DOC conversion is not supported. Open it in a compatible editor and save DOCX first. ZIP can preserve the original.';
  if (source === 'zip')
    return 'Extract regular entries as separate copies. Archives are limited to 400 files / 100 MB expanded. No files are executed.';
  if (source === 'pptx' || source === 'odp')
    return 'Basic slide text, images and rectangles only. Themes, masters, animations, complex objects and exact layout may change. PDF/images require explicit simplified-layout consent; unsupported content is refused.';
  if (source === 'pdf')
    return 'Text extraction uses existing PDF text, not OCR. Reading order and tables may change; scanned files require OCR Studio. Image outputs include every page.';
  if (source === 'tiff')
    return 'All TIFF image directories are converted. Multipage outputs remain separate files (or pages in a PDF).';
  if (pictures.includes(source as Format))
    return 'JPEG/BMP flatten transparency onto the chosen background. SVG is rasterized after rejecting active or external content. Animation is unsupported.';
  if (source === 'json' || sheets.includes(source as Format))
    return 'All worksheets are retained. CSV/TSV create one file per sheet; JSON uses a typed workbook schema. Formulas are not calculated. Macros, charts and advanced workbook objects are not transferred; unsupported formula round trips are refused.';
  if (source === 'rtf' || target === 'rtf')
    return 'RTF supports basic formatting and simple tables. Lists become text. Pictures and embedded objects are omitted.';
  if (source === 'odt' || target === 'odt')
    return 'ODT preserves basic text, headings, lists, tables and embedded raster images. Page styles, comments, drawings and fields are simplified.';
  return 'Document conversion rebuilds structure using Writer. Exact layout, fields and floating objects may change. PDF uses rendered pages plus searchable text; Markdown cannot represent all rich formatting.';
}
