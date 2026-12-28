export const operations = [
  'trim',
  'collapse spaces',
  'remove blank lines',
  'unique lines',
  'sort lines',
  'uppercase',
  'lowercase',
  'number lines',
  'reverse lines',
  'remove numbering',
  'normalize Unicode',
  'quote CSV fields',
  'sentence case',
] as const;
type Operation = (typeof operations)[number];
export interface Extension {
  name: string;
  steps: Operation[];
  version: 1;
}
export const sample: Extension = {
  version: 1,
  name: 'Clean checklist',
  steps: ['trim', 'remove blank lines', 'unique lines', 'number lines'],
};
export function parseExtension(raw: string): Extension {
  const ext = JSON.parse(raw) as Extension;
  if (
    !ext ||
    ext.version !== 1 ||
    typeof ext.name !== 'string' ||
    !ext.name.trim() ||
    ext.name.length > 50 ||
    !Array.isArray(ext.steps) ||
    !ext.steps.length ||
    ext.steps.length > 12 ||
    !ext.steps.every((s) => operations.includes(s)) ||
    Object.keys(ext).some((k) => !['version', 'name', 'steps'].includes(k))
  )
    throw Error('Choose a version 1 extension with a name and 1–12 supported steps.');
  return { name: ext.name.trim(), steps: ext.steps, version: 1 };
}
export function applyExtension(source: string, ext: Extension) {
  let lines = source.split(/\r?\n/);
  for (const step of ext.steps) {
    switch (step) {
      case 'reverse lines':
        lines.reverse();
        break;
      case 'remove numbering':
        lines = lines.map((s) => s.replace(/^\s*\d+[.)]\s+/u, ''));
        break;
      case 'normalize Unicode':
        lines = lines.map((s) => s.normalize('NFC'));
        break;
      case 'quote CSV fields':
        lines = lines.map((s) => '"' + s.replaceAll('"', '""') + '"');
        break;
      case 'sentence case':
        lines = lines.map((s) => s.replace(/\p{L}/u, (c) => c.toUpperCase()));
        break;
      case 'trim':
        lines = lines.map((s) => s.trim());
        break;
      case 'remove blank lines':
        lines = lines.filter((s) => s.trim());
        break;
      case 'collapse spaces':
        lines = lines.map((s) => s.replace(/\s+/gu, ' '));
        break;
      case 'unique lines':
        lines = [...new Set(lines)];
        break;
      case 'sort lines':
        lines.sort(new Intl.Collator(undefined, { numeric: true }).compare);
        break;
      case 'uppercase':
        lines = lines.map((s) => s.toUpperCase());
        break;
      case 'lowercase':
        lines = lines.map((s) => s.toLowerCase());
        break;
      case 'number lines':
        lines = lines.map((s, i) => i + 1 + '. ' + s);
        break;
    }
    if (lines.join('\n').length > 200000) throw Error('The result is too large. Use fewer lines.');
  }
  return lines.join('\n');
}
