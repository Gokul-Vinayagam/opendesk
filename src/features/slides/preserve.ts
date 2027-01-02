import { groupRuns } from './phrase';
import { worksheet, updateSheet, recalculate } from '../files/officeCopy';
import { strToU8 } from 'fflate';
import { attribute, children, descendants, escapeXml, xmlDocument } from '../converter/xml';
import { relativePath } from '../converter/slideModel';
import { workerRequest } from '../converter/worker';

export type Parts = Record<string, Uint8Array>;
export type Changes = Map<number, Map<number, string>>;
export type Source = {
  format?: 'docx' | 'xlsx';
  labels?: string[];
  slideIds?: string[];
  entries: Parts;
  paths: string[];
  name: string;
};
const decode = (bytes: Uint8Array) =>
  new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);

export function powerpointSource(entries: Parts, name: string): Source {
  const paths = Object.keys(entries);
  if (paths.some((path) => /(^|\/)(_xmlsignatures\/|vbaProject\.bin$)/i.test(path)))
    throw new Error('Signed or macro-enabled packages are not supported for text editing.');
  const read = (path: string) => {
    if (!entries[path]) throw new Error('Missing PowerPoint part.');
    return xmlDocument(decode(entries[path]));
  };
  const types = read('[Content_Types].xml');
  if (
    !descendants(types, 'Override').some(
      (node) =>
        attribute(node, 'PartName') === '/ppt/presentation.xml' &&
        attribute(node, 'ContentType') ===
          'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml',
    )
  )
    throw new Error('Expected a standard PPTX presentation.');
  const presentation = 'ppt/presentation.xml';
  const links = new Map<string, string>();
  for (const rel of descendants(read('ppt/_rels/presentation.xml.rels'), 'Relationship')) {
    if (attribute(rel, 'TargetMode') === 'External' || !attribute(rel, 'Type').endsWith('/slide'))
      continue;
    const id = attribute(rel, 'Id');
    if (links.has(id)) throw new Error('Duplicate slide relationship.');
    links.set(id, relativePath(presentation, attribute(rel, 'Target')));
  }
  const list = children(read(presentation).documentElement, 'sldIdLst')[0];
  if (!list) throw new Error('This presentation has no slide list.');
  const nodes = children(list, 'sldId');
  const ids = nodes.map((el) => el.getAttribute('id') ?? '');
  const slideIds =
    ids.every((v) => /^[1-9]\d{0,9}$/.test(v)) && new Set(ids).size === ids.length
      ? ids
      : undefined;
  const slides = nodes.map((el) => {
    const id = Array.from(el.attributes).find(
      (a) => a.localName === 'id' && a.namespaceURI?.endsWith('/relationships'),
    )?.value;
    const path = id && links.get(id);
    if (!path || !entries[path] || !/^ppt\/slides\/[^/]+\.xml$/i.test(path))
      throw new Error('Invalid slide relationship.');
    return path;
  });
  if (!slides.length || new Set(slides).size !== slides.length)
    throw new Error('Invalid slide list.');
  return { entries, paths: slides, name, slideIds };
}

function page(bytes: Uint8Array, word = false) {
  if (!bytes || bytes.length > 4_000_000)
    throw new Error('This part exceeds the text editor’s 4 MB XML limit.');
  const raw = decode(bytes);
  const doc = xmlDocument(raw);
  if (
    !(word ? ['document', 'hdr', 'ftr', 'footnotes', 'endnotes'] : ['sld']).includes(
      doc.documentElement.localName,
    )
  )
    throw new Error('Invalid Office XML.');
  const fields = new Set<Element>();
  if (word) {
    let depth = 0;
    for (const el of Array.from(doc.getElementsByTagName('*'))) {
      if (el.localName === 'fldChar') {
        const state = attribute(el, 'fldCharType');
        if (state === 'begin') depth++;
        if (state === 'end') depth = Math.max(0, depth - 1);
      }
      if (depth && el.localName === 't') fields.add(el);
    }
  }

  const all = descendants(doc, 't');
  const runs = all.flatMap((node, index) => {
    const parent = node.parentElement;
    if (
      parent?.localName !== 'r' ||
      fields.has(node) ||
      (word
        ? !/\/wordprocessingml\/(2006\/)?main$/.test(node.namespaceURI ?? '')
        : !node.namespaceURI?.endsWith('/drawingml/2006/main') &&
          !node.namespaceURI?.endsWith('/drawingml/main')) ||
      node.children.length
    )
      return [];
    let object: Element | null = parent;
    if (word) {
      while (object) {
        if (['del', 'sdt', 'fldSimple', 'moveFrom'].includes(object.localName)) return [];
        object = object.parentElement;
      }
      const pr = children(parent, 'rPr')[0];
      const has = (tag: string) =>
        pr && children(pr, tag).some((e) => !['0', 'false', 'off'].includes(attribute(e, 'val')));
      if (has('vanish')) return [];
      return [
        { index, text: node.textContent ?? '', name: 'Word', bold: !!has('b'), italic: !!has('i') },
      ];
    }
    while (object && !['sp', 'graphicFrame', 'cxnSp'].includes(object.localName))
      object = object.parentElement;
    const props = object && descendants(object, 'cNvPr')[0];
    const style = children(parent, 'rPr')[0];
    return [
      {
        index,
        text: node.textContent ?? '',
        name: (props && attribute(props, 'name')) || 'Slide text',
        bold: style?.getAttribute('b') === '1',
        italic: style?.getAttribute('i') === '1',
      },
    ];
  });
  return { raw, doc, all, runs };
}
export function textGroups(file: Source, index: number, join: boolean) {
  if (file.format === 'xlsx') return groupRuns(worksheet(file, index).runs);
  const { runs, all } = page(file.entries[file.paths[index]], file.format === 'docx');
  return groupRuns(runs, join ? all : undefined);
}
export const textRuns = (file: Source, index: number) =>
  file.format === 'xlsx'
    ? worksheet(file, index).runs
    : page(file.entries[file.paths[index]], file.format === 'docx').runs;

// Keep original XML bytes outside changed text spans, including extension namespaces.
// Check the resulting tree against an independently edited DOM before writing a copy.
export function patchSlide(bytes: Uint8Array, changes: Map<number, string>, word = false) {
  const { raw, doc, all, runs } = page(bytes, word);
  const keepSpaces = new Set<number>();
  const allowed = new Set(runs.map((run) => run.index));
  const unsafe = 'This part uses an unsupported text encoding. No copy was written.';
  for (const [index, value] of changes) {
    if (
      !allowed.has(index) ||
      value.length > 32767 ||
      Array.from(value).some((c) => c.charCodeAt(0) < 32 && c !== '\t')
    )
      throw new Error('Use a single line of valid text per formatting run.');
    if (word && value.trim() !== value && all[index].getAttribute('xml:space') !== 'preserve') {
      if (all[index].hasAttribute('xml:space'))
        throw Error('This Word run explicitly trims boundary spaces.');
      keepSpaces.add(index);
      all[index].setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
    }
    all[index].textContent = value;
  }
  let index = 0;
  const xml = raw.replace(
    /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|(<((?:[\w.-]+:)?t)(?=[\s/>])(?:[^>"']|"[^"]*"|'[^']*')*>)([^<]*)/g,
    (span: string, tag: string | undefined, key: string, content: string) => {
      if (!tag) return span;
      const target = changes.get(index++);
      if (target === undefined) return span;
      if (keepSpaces.has(index - 1)) tag = tag.replace(/(\/?>)$/, ' xml:space="preserve"$1');
      if (tag.endsWith('/>'))
        return tag.slice(0, -2) + '>' + escapeXml(target) + '</' + key + '>' + content;
      return tag + escapeXml(target);
    },
  );
  if (index !== all.length) throw new Error(unsafe);
  if (!doc.isEqualNode(xmlDocument(xml))) throw new Error(unsafe);
  return strToU8(xml);
}

export async function writeCopy(source: Source, changes: Changes, signal: AbortSignal) {
  const entries = { ...source.entries };
  for (const [i, edits] of changes) {
    signal.throwIfAborted();
    const path = source.paths[i];
    entries[path] =
      source.format === 'xlsx'
        ? updateSheet(source, i, edits)
        : patchSlide(entries[path], edits, source.format === 'docx');
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  if (source.format === 'xlsx') recalculate(entries);
  const data = await workerRequest<Uint8Array<ArrayBuffer>>(
    () => new Worker(new URL('./preserve.worker.ts', import.meta.url), { type: 'module' }),
    entries,
    signal,
    () => {},
  );
  const type =
    source.format === 'xlsx'
      ? 'spreadsheetml.sheet'
      : source.format === 'docx'
        ? 'wordprocessingml.document'
        : 'presentationml.presentation';
  return new File([data], source.name.replace(/(?:-edited)*\.(pptx|docx|xlsx)$/i, '-edited.$1'), {
    type: 'application/vnd.openxmlformats-officedocument.' + type,
  });
}
