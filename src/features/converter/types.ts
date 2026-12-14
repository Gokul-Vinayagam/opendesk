export const formats = [
  'docx',
  'doc',
  'odt',
  'rtf',
  'txt',
  'html',
  'md',
  'pdf',
  'opendoc',
  'xlsx',
  'xls',
  'csv',
  'tsv',
  'ods',
  'json',
  'xml',
  'pptx',
  'odp',
  'png',
  'jpg',
  'webp',
  'svg',
  'bmp',
  'tiff',
  'zip',
] as const;
export type Format = (typeof formats)[number];
export interface Options {
  width: number;
  height: number;
  aspect: boolean;
  quality: number;
  background: string;
  dpi: number;
  formulaMode: 'values' | 'formulas';
  safeCsv: boolean;
  simplified: boolean;
  pattern: string;
  prefix: string;
}
export const defaults: Options = {
  width: 0,
  height: 0,
  aspect: true,
  quality: 0.85,
  background: '#ffffff',
  dpi: 144,
  formulaMode: 'values',
  safeCsv: true,
  simplified: false,
  pattern: '{name}-converted',
  prefix: '',
};
export interface Output {
  name: string;
  blob: Blob;
  preview?: string;
}
export interface Result {
  outputs: Output[];
  warnings: string[];
}
export interface Job {
  id: string;
  file: File;
  source: Format | 'unknown';
  target: Format;
  status: 'queued' | 'working' | 'done' | 'failed' | 'cancelled';
  progress: string;
  result?: Result;
  error?: string;
}
export interface History {
  id: string;
  name: string;
  source: string;
  target: string;
  time: number;
  size: number;
  files: string[];
}
export const mime: Partial<Record<Format, string>> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  odt: 'application/vnd.oasis.opendocument.text',
  rtf: 'application/rtf',
  txt: 'text/plain;charset=utf-8',
  html: 'text/html;charset=utf-8',
  md: 'text/markdown;charset=utf-8',
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  csv: 'text/csv;charset=utf-8',
  tsv: 'text/tab-separated-values;charset=utf-8',
  json: 'application/json',
  xml: 'application/xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  bmp: 'image/bmp',
  zip: 'application/zip',
};
export const textBlob = (text: string, format: Format) => new Blob([text], { type: mime[format] });
export const safeName = (name: string) =>
  name
    .split('')
    .map((c) => (c.charCodeAt(0) < 32 ? '_' : c))
    .join('')
    .replace(/[/\\<>:"|?*]/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 160) || 'converted';
export const outputName = (name: string, target: string, o: Options, index = 1) =>
  safeName(
    o.prefix +
      o.pattern
        .replaceAll('{name}', name.replace(/\.[^.]+$/, ''))
        .replaceAll('{index}', String(index))
        .replaceAll('{format}', target),
  ) +
  '.' +
  target;
