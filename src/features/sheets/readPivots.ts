import { DOMParser } from '@xmldom/xmldom';
import { strFromU8 } from 'fflate';
import { readMetric, reportOrder, readShare } from './pivotExchange';
import { sameReport } from './pivotPackage';
import { calculate } from './formulas';
import { rangeOf, type Book, type Results } from './model';
import type { PivotSpec } from './pivotMetrics';
type Files = Record<string, Uint8Array>;
function read(files: Files, path: string) {
  const bytes = files['xl/' + path];
  if (!bytes || bytes.length > 2000000) throw Error('Missing or oversized pivot definition.');
  const xml = strFromU8(bytes);
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error('Unsupported XML.');
  const reject = () => {
    throw Error('Malformed pivot definition.');
  };
  return new DOMParser({
    errorHandler: { error: reject, fatalError: reject, warning: reject },
  }).parseFromString(xml, 'application/xml');
}
function only(doc: Document | Element, tag: string) {
  const list = doc.getElementsByTagNameNS('*', tag);
  if (list.length !== 1) throw Error('Expected one ' + tag);
  return list[0];
}
function target(files: Files, path: string, kind: string) {
  const doc = read(files, path);
  const list = Array.from(doc.getElementsByTagNameNS('*', 'Relationship')).filter((r) =>
    r.getAttribute('Type')?.endsWith('/' + kind),
  );
  if (list.length !== 1 || list[0].getAttribute('TargetMode') === 'External') return;
  return list[0].getAttribute('Target');
}
// Only relink isolated summaries created by this exporter, never overwrite an edited cell.
export function readPivots(book: Book, files: Files) {
  if (!Object.keys(files).some((k) => k.startsWith('xl/pivotTables/pivotTable'))) return;
  let values: Results | undefined,
    remaining = 50000;
  const linked = new Set<string>();
  for (const [index, sheet] of book.sheets.entries()) {
    const n = index + 1,
      part = 'pivotTables/pivotTable' + n + '.xml';
    if (!files['xl/' + part]) continue;
    try {
      const table = read(files, part);
      const order = reportOrder(n, table.documentElement.getAttribute('name'));
      if (!order) continue;
      const cache = 'pivotCache/pivotCacheDefinition' + n + '.xml';
      if (
        target(files, 'worksheets/_rels/sheet' + n + '.xml.rels', 'pivotTable') !== '../' + part ||
        target(files, 'pivotTables/_rels/pivotTable' + n + '.xml.rels', 'pivotCacheDefinition') !==
          '../' + cache
      )
        throw Error('Link changed.');
      const origin = only(read(files, cache), 'worksheetSource');
      const source = book.sheets.find((s) => s.name === origin.getAttribute('sheet'));
      if (
        !source ||
        source === sheet ||
        source.pivot ||
        linked.has(sheet.id) ||
        sheet.protected ||
        sheet.merges.length
      )
        throw Error('Missing source.');
      const range = origin.getAttribute('ref') ?? '';
      const { s, e } = rangeOf(range);
      remaining -= (e.r - s.r) * (e.c - s.c + 1);
      if (remaining < 0) throw Error('Too many rows.');
      const measure = only(table, 'dataField'),
        operation = measure.getAttribute('subtotal');
      const metric = readMetric(operation);
      if (!metric) throw Error('Unsupported aggregation.');
      const axis = (tag: string) => {
        const field = only(only(table, tag), 'field').getAttribute('x');
        if (!field || !/^\d+$/.test(field)) throw Error('Invalid pivot field.');
        return s.c + Number(field);
      };
      const column = table.getElementsByTagNameNS('*', 'colFields').length
        ? axis('colFields')
        : undefined;
      const row = axis('rowFields');
      if (
        table.getElementsByTagNameNS('*', 'field').length !== (column === undefined ? 1 : 2) ||
        column === row ||
        !measure.hasAttribute('fld')
      )
        throw Error('Unsupported pivot fields.');
      const spec: PivotSpec = {
        source: source.id,
        range,
        row,
        ...(column === undefined ? {} : { column }),
        value: s.c + Number(measure.getAttribute('fld')),
        metric,
        totals: table.documentElement.getAttribute('rowGrandTotals') === '1',
        order,
        share: readShare(measure.getAttribute('showDataAs')),
        filtered: false,
      };
      values ??= calculate(book);
      if (!sameReport(source, { ...sheet, pivot: spec }, values)) throw Error('Results changed.');
      sheet.pivot = spec;
      sheet.protected = true;
      linked.add(source.id);
    } catch {
      (book.importWarnings ??= []).push(
        sheet.name + ' imported as cells. Check the pivot definition or source before rebuilding.',
      );
    }
  }
}
