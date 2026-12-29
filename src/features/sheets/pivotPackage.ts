import { append, relationship, part, ns, type Files } from './pivotParts';
import { escapeXml } from '../converter/xml';
import { address, rangeOf, type Book, type Sheet, type Results, type Value } from './model';
import { summarize } from './pivot';
export const aggregates = ['sum', 'count', 'average', 'min', 'max', 'product', 'stdev'] as const;
export function sameReport(source: Sheet, target: Sheet, results: Results) {
  if (!target.pivot) return false;
  const expected = summarize(source, target.pivot, results);
  return (
    Object.keys(expected.cells).length === Object.keys(target.cells).length &&
    Object.entries(expected.cells).every(([key, c]) => c.input === target.cells[key]?.input)
  );
}
function valueXml(v: Value) {
  if (v === '') return '<m/>';
  if (typeof v === 'number' && Number.isFinite(v)) return '<n v="' + v + '"/>';
  if (typeof v === 'boolean') return '<b v="' + Number(v) + '"/>';
  if (typeof v !== 'string' || v.length > 1024 || /\p{Cc}|_x[\da-f]{4}_/iu.test(v))
    throw Error('Check for unsupported pivot source values.');
  return '<s v="' + escapeXml(v) + '"/>';
}
export function writePivots(files: Files, book: Book, results: Results) {
  const caches: string[] = [];
  let budget = 50000;
  for (const [index, sheet] of book.sheets.entries()) {
    const p = sheet.pivot;
    if (!p) continue;
    const source = book.sheets.find((s) => s.id === p.source);
    const problem = sheet.name + ' · ';
    if (
      !source ||
      source.pivot ||
      p.detail !== undefined ||
      p.column !== undefined ||
      p.row === p.value ||
      p.where?.length ||
      p.top ||
      p.filtered ||
      p.share !== 'value' ||
      (p.groupBy && p.groupBy !== 'value') ||
      p.order !== 'source' ||
      !aggregates.some((a) => a === p.metric)
    )
      throw Error(
        problem +
          'Use one row field in source order and a separate numeric value field without filters or grouping.',
      );
    const { s, e } = rangeOf(p.range);
    const width = e.c - s.c + 1;
    budget -= width * (e.r - s.r);
    if (budget < 0 || width > 100 || caches.length >= 20)
      throw Error(
        'Limit the XLSX export to 20 pivots, 100 columns per range and 50,000 source cells in total.',
      );
    if (!sameReport(source, sheet, results))
      throw Error(problem + 'Refresh this pivot before exporting.');
    const data = results[source.id];
    const headers = Array.from({ length: width }, (_, i) => data[address(s.r, s.c + i)]);
    if (
      !headers.every(
        (v) =>
          typeof v === 'string' && v.trim() && v.length <= 200 && !/\p{Cc}|_x[\da-f]{4}_/iu.test(v),
      ) ||
      new Set(headers.map((v) => String(v).toLowerCase())).size !== width
    )
      throw Error(problem + 'Use unique text column headings.');
    const group = p.row - s.c,
      measure = p.value - s.c;
    const labels = new Map<string, number>();
    const seen = new Set<string>();
    const records: string[] = [];
    let size = 0;
    for (let r = s.r + 1; r <= e.r; r++) {
      const row = headers.map((_, c) => data[address(r, c + s.c)] ?? '');
      const key = row[group];
      if (
        typeof key !== 'string' ||
        !key.trim() ||
        typeof row[measure] !== 'number' ||
        row.some(
          (v) => typeof v === 'string' && /^#(REF!|N\/A|DIV\/0!|VALUE!|NAME\?|NUM!|SPILL!)/.test(v),
        )
      )
        throw Error(
          problem + 'Use nonempty text row labels and numeric values. Check formula errors.',
        );
      if (!labels.has(key)) {
        if (seen.has(key.toLowerCase()))
          throw Error(problem + 'Combine labels differing only in capitalization.');
        seen.add(key.toLowerCase());
        labels.set(key, labels.size);
      }
      const record =
        '<r>' +
        row
          .map((v, j) => (j === group ? '<x v="' + labels.get(key) + '"/>' : valueXml(v)))
          .join('') +
        '</r>';
      size += record.length;
      if (size > 5000000) throw Error(problem + 'Narrow the source range before exporting.');
      records.push(record);
    }
    const n = index + 1,
      id = 'rIdPivot' + n;
    const table = 'pivotTable' + n + '.xml',
      cache = 'pivotCacheDefinition' + n + '.xml',
      rows = 'pivotCacheRecords' + n + '.xml';
    const shared = Array.from(labels.keys());
    const fields = headers
      .map(
        (h, i) =>
          '<cacheField name="' +
          escapeXml(String(h)) +
          '">' +
          (i === group
            ? '<sharedItems count="' +
              labels.size +
              '">' +
              shared.map(valueXml).join('') +
              '</sharedItems>'
            : '') +
          '</cacheField>',
      )
      .join('');
    const subtotal = p.metric === 'stdev' ? 'stdDev' : p.metric;
    const items = shared.map((_, i) => '<item x="' + i + '"/>').join('');
    const pivots = headers
      .map((_, j) =>
        j === group
          ? '<pivotField axis="axisRow" showAll="0"><items count="' +
            (labels.size + 1) +
            '">' +
            items +
            '<item t="default"/></items></pivotField>'
          : j === measure
            ? '<pivotField dataField="1" showAll="0"/>'
            : '<pivotField showAll="0"/>',
      )
      .join('');
    const count = labels.size + Number(p.totals);
    const itemsXml =
      shared.map((_, i) => '<i><x v="' + i + '"/></i>').join('') +
      (p.totals ? '<i t="grand"><x/></i>' : '');
    const caption = 'OpenDesk ' + p.metric + ' ' + n;
    if (headers.some((v) => String(v).toLowerCase() === caption.toLowerCase()))
      throw Error(problem + 'Rename the column named ' + caption + '.');
    part(
      files,
      'pivotTables/' + table,
      'pivotTable',
      '<pivotTableDefinition' +
        ns +
        ' name="OpenDeskPivot' +
        n +
        '" cacheId="' +
        n +
        '" dataCaption="Values" grandTotalCaption="Grand total" rowHeaderCaption="' +
        escapeXml(String(headers[group])) +
        '" rowGrandTotals="' +
        Number(p.totals) +
        '" colGrandTotals="' +
        Number(p.totals) +
        '" compact="0" compactData="0" createdVersion="6" updatedVersion="6" minRefreshableVersion="3" useAutoFormatting="1">' +
        '<location ref="A1:B' +
        (count + 1) +
        '" firstHeaderRow="1" firstDataRow="1" firstDataCol="1"/><pivotFields count="' +
        width +
        '">' +
        pivots +
        '</pivotFields><rowFields count="1"><field x="' +
        group +
        '"/></rowFields><rowItems count="' +
        count +
        '">' +
        itemsXml +
        '</rowItems><colItems count="1"><i t="data"><x/></i></colItems><dataFields count="1"><dataField name="' +
        caption +
        '" fld="' +
        measure +
        '" subtotal="' +
        subtotal +
        '"/></dataFields><pivotTableStyleInfo name="PivotStyleLight16" showRowHeaders="1" showColHeaders="1" showRowStripes="0" showColStripes="0"/></pivotTableDefinition>',
    );
    part(
      files,
      'pivotCache/' + cache,
      'pivotCacheDefinition',
      '<pivotCacheDefinition' +
        ns +
        ' r:id="rId1" saveData="1" refreshOnLoad="0" createdVersion="6" refreshedVersion="6" minRefreshableVersion="3" recordCount="' +
        records.length +
        '"><cacheSource type="worksheet"><worksheetSource ref="' +
        p.range +
        '" sheet="' +
        escapeXml(source.name) +
        '"/></cacheSource><cacheFields count="' +
        width +
        '">' +
        fields +
        '</cacheFields></pivotCacheDefinition>',
    );
    part(
      files,
      'pivotCache/' + rows,
      'pivotCacheRecords',
      '<pivotCacheRecords' +
        ns +
        ' count="' +
        records.length +
        '">' +
        records.join('') +
        '</pivotCacheRecords>',
    );
    relationship(files, '_rels/workbook.xml', id, 'pivotCacheDefinition', 'pivotCache/' + cache);
    relationship(
      files,
      'worksheets/_rels/sheet' + n + '.xml',
      'rIdODPivot',
      'pivotTable',
      '../pivotTables/' + table,
    );
    relationship(
      files,
      'pivotTables/_rels/' + table,
      'rId1',
      'pivotCacheDefinition',
      '../pivotCache/' + cache,
    );
    relationship(files, 'pivotCache/_rels/' + cache, 'rId1', 'pivotCacheRecords', rows);
    caches.push('<pivotCache cacheId="' + n + '" r:id="' + id + '"/>');
  }
  if (caches.length)
    append(
      files,
      'xl/workbook.xml',
      'workbook',
      '<pivotCaches>' + caches.join('') + '</pivotCaches>',
    );
}
