import { strToU8 } from 'fflate';
import { attribute, children, descendants, xmlDocument } from '../converter/xml';
import { relativePath } from '../converter/slideModel';
import { workerRequest } from '../converter/worker';
import type { Parts, Source } from '../slides/preserve';

function read(parts: Parts, path: string, limit = 4_000_000) {
  const data = parts[path];
  if (!data || data.byteLength > limit)
    throw new Error('Missing or oversized Office part. Try the full editor.');
  return xmlDocument(new TextDecoder('utf-8', { fatal: true }).decode(data));
}
export async function loadOffice(file: File, signal: AbortSignal) {
  if (file.size > 30_000_000) throw new Error('Open a file under 30 MB.');
  const entries = await workerRequest<Parts>(
    () => new Worker(new URL('../slides/import.worker.ts', import.meta.url), { type: 'module' }),
    await file.arrayBuffer(),
    signal,
    () => {},
  );
  signal.throwIfAborted();
  if (/\.pptx$/i.test(file.name))
    return (await import('../slides/preserve')).powerpointSource(entries, file.name);
  return officeSource(entries, file.name);
}

export function officeSource(entries: Parts, name: string): Source {
  const files = Object.keys(entries);
  const word = /\.docx$/i.test(name);
  const path = word ? 'word/document.xml' : 'xl/workbook.xml';
  const type = word ? 'wordprocessingml.document' : 'spreadsheetml.sheet';
  if (
    !descendants(read(entries, '[Content_Types].xml'), 'Override').some(
      (e) =>
        attribute(e, 'PartName') === '/' + path &&
        attribute(e, 'ContentType') ===
          'application/vnd.openxmlformats-officedocument.' + type + '.main+xml',
    ) ||
    files.some((f) => /(^|\/)(_xmlsignatures\/|vbaProject\.bin$)/i.test(f))
  )
    throw new Error('Choose a standard, unsigned DOCX or XLSX without macros.');
  const doc = read(entries, path);
  const protectedError = 'This file has editing restrictions. Use an unprotected copy.';
  if (word) {
    if (doc.documentElement.localName !== 'document') throw new Error('Invalid Word file.');
    if (
      entries['word/settings.xml'] &&
      descendants(read(entries, 'word/settings.xml'), 'documentProtection').some(
        (e) => !['0', 'false', 'off'].includes(attribute(e, 'enforcement')),
      )
    )
      throw new Error(protectedError);
    const paths = [
      path,
      ...files.filter((f) => /^word\/(header\d+|footer\d+|footnotes|endnotes)\.xml$/.test(f)),
    ];
    return {
      name,
      entries,
      paths,
      format: 'docx',
      labels: paths.map((f, i) => (i ? f.slice(5, -4) : 'Document')),
    };
  }
  if (descendants(doc, 'workbookProtection').length) throw new Error(protectedError);
  const links = new Map(
    descendants(read(entries, 'xl/_rels/workbook.xml.rels'), 'Relationship')
      .filter(
        (e) =>
          attribute(e, 'Type').endsWith('/worksheet') && attribute(e, 'TargetMode') !== 'External',
      )
      .map((e) => [attribute(e, 'Id'), relativePath(path, attribute(e, 'Target'))]),
  );
  const sheets = descendants(doc, 'sheet').filter(
    (e) => !['hidden', 'veryHidden'].includes(attribute(e, 'state')),
  );
  const paths = sheets.map((e) => {
    const part = links.get(attribute(e, 'id'));
    if (!part || !/^xl\/worksheets\/[^/]+\.xml$/.test(part) || !entries[part])
      throw new Error('Unsupported worksheet reference.');
    return part;
  });
  if (!paths.length || new Set(paths).size !== paths.length)
    throw new Error('Missing or ambiguous worksheets.');
  return { name, entries, paths, format: 'xlsx', labels: sheets.map((e) => attribute(e, 'name')) };
}
const number = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/;
const plain = (el?: Element) => el && el.children.length === 1 && children(el, 't')[0]?.textContent;
export function worksheet(source: Source, index: number, changes?: Map<number, string>) {
  const doc = read(source.entries, source.paths[index]);
  if (doc.documentElement.localName !== 'worksheet' || descendants(doc, 'sheetProtection').length)
    throw new Error('Protected or unsupported sheet. It will be kept unchanged.');
  const strings = source.entries['xl/sharedStrings.xml']
    ? children(read(source.entries, 'xl/sharedStrings.xml').documentElement, 'si')
    : [];
  const cells = descendants(doc, 'c');
  if (cells.length > 50000) throw new Error('Over 50,000 cells. Open in Sheets instead.');
  const runs = cells.flatMap((c, index) => {
    const name = attribute(c, 'r');
    if (
      !/^[A-Z]{1,3}\d+$/.test(name) ||
      c.parentElement?.localName !== 'row' ||
      c.children.length !== 1 ||
      c.hasAttribute('cm') ||
      c.hasAttribute('vm')
    )
      return [];
    const kind = attribute(c, 't') || 'n';
    const v = children(c, 'v')[0]?.textContent;
    const text =
      kind === 's' && v
        ? plain(strings[Number(v)])
        : kind === 'inlineStr'
          ? plain(children(c, 'is')[0])
          : kind === 'str' || (kind === 'n' && v && number.test(v))
            ? v
            : undefined;
    if (typeof text !== 'string') return [];
    const value = changes?.get(index);
    if (value !== undefined) {
      if (kind === 'n') {
        if (
          !number.test(value) ||
          !Number.isFinite(Number(value)) ||
          value
            .replace(/e.*/i, '')
            .replace(/^[+\-0.]+/, '')
            .replace('.', '').length > 15
        )
          throw new Error(name + ' needs a number with up to 15 significant digits.');
        c.firstElementChild!.textContent = value;
      } else {
        if (value.length > 32767 || /[\r\n]|_x[\da-f]{4}_/i.test(value))
          throw new Error('Use a single line without Excel escape sequences.');
        const make = (key: string) =>
          doc.createElementNS(c.namespaceURI, c.prefix ? c.prefix + ':' + key : key);
        const inline = make('is'),
          t = make('t');
        t.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
        t.textContent = value;
        inline.appendChild(t);
        c.setAttribute('t', 'inlineStr');
        c.replaceChildren(inline);
      }
    }
    return [
      {
        index,
        numeric: kind === 'n',
        name: name + (kind === 'n' ? ' · Number' : ' · Text'),
        text,
        bold: false,
        italic: false,
      },
    ];
  });
  if (changes) {
    const valid = new Set(runs.map((r) => r.index));
    for (const i of changes.keys()) if (!valid.has(i)) throw new Error('Cannot edit this cell.');
  }
  return { runs, doc };
}
function serialize(doc: Document) {
  const xml = new XMLSerializer().serializeToString(doc);
  xmlDocument(xml);
  return strToU8(xml);
}
export function updateSheet(source: Source, index: number, changes: Map<number, string>) {
  return serialize(worksheet(source, index, changes).doc);
}
export function recalculate(entries: Parts) {
  const path = 'xl/workbook.xml';
  const doc = read(entries, path);
  const root = doc.documentElement;
  let props = children(root, 'calcPr')[0];
  if (!props) {
    props = doc.createElementNS(
      root.namespaceURI,
      root.prefix ? root.prefix + ':calcPr' : 'calcPr',
    );
    const next = Array.from(root.children).find((e) =>
      [
        'oleSize',
        'customWorkbookViews',
        'pivotCaches',
        'smartTagPr',
        'smartTagTypes',
        'webPublishing',
        'fileRecoveryPr',
        'webPublishObjects',
        'extLst',
      ].includes(e.localName),
    );
    root.insertBefore(props, next ?? null);
  }
  props.setAttribute('fullCalcOnLoad', '1');
  entries[path] = serialize(doc);
}
