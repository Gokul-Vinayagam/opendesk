import { strFromU8, strToU8 } from 'fflate';
const root = 'http://schemas.openxmlformats.org/';
const office = root + 'officeDocument/2006/relationships';
export const ns = ' xmlns="' + root + 'spreadsheetml/2006/main" xmlns:r="' + office + '"';
const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
export type Files = Record<string, Uint8Array>;
export function append(files: Files, path: string, tag: string, part: string) {
  const s = strFromU8(files[path]);
  if (!s.includes('</' + tag + '>')) throw Error('Cannot update the generated workbook package.');
  files[path] = strToU8(s.replace('</' + tag + '>', () => part + '</' + tag + '>'));
}
export function relationship(files: Files, path: string, id: string, kind: string, target: string) {
  const key = 'xl/' + path + '.rels';
  files[key] ??= strToU8(
    xml + '<Relationships xmlns="' + root + 'package/2006/relationships"></Relationships>',
  );
  append(
    files,
    key,
    'Relationships',
    '<Relationship Id="' + id + '" Type="' + office + '/' + kind + '" Target="' + target + '"/>',
  );
}
export function part(files: Files, path: string, kind: string, content: string) {
  files['xl/' + path] = strToU8(xml + content);
  append(
    files,
    '[Content_Types].xml',
    'Types',
    '<Override PartName="/xl/' +
      path +
      '" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.' +
      kind +
      '+xml"/>',
  );
}
