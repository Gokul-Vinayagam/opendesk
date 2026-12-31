import type { WriterNode } from '../../writer/model';
import type { Revision } from './rules';

function reviseBody(node: WriterNode, edit: Revision) {
  if (!node.content) return;
  let parts: { text: string }[] = [];
  const flush = () => {
    if (parts.length) edit.rich(parts, 'Writer body');
    parts = [];
  };
  for (const child of node.content) {
    if (child.type === 'text' && child.text !== undefined) {
      const isolated = child.marks?.some((m) => m.type === 'link' || m.type === 'comment');
      if (isolated) flush();
      parts.push(child as WriterNode & { text: string });
      if (isolated) flush();
    } else {
      flush();
      reviseBody(child, edit);
    }
  }
  flush();
  node.content = node.content.filter((c) => c.type !== 'text' || c.text);
}

export async function project(raw: string, ext: string, id: string, name: string, edit: Revision) {
  if (ext === 'opendoc') {
    const { readWriter } = await import('../../writer/model');
    const doc = readWriter(raw);
    reviseBody(doc.body, edit);
    for (const setup of [doc.setup, doc.setup.first, doc.setup.even])
      if (setup) {
        setup.header = edit.line(setup.header, 'Header');
        setup.footer = edit.line(setup.footer, 'Footer');
      }
    const data = JSON.stringify({ ...doc, id, name });
    readWriter(data);
    return data;
  }
  if (ext === 'opensheet') {
    const { readNative } = await import('../../sheets/validate');
    const { scalar } = await import('../../sheets/model');
    const book = readNative(raw);
    for (const sheet of book.sheets) {
      if (sheet.protected || sheet.pivot) continue;
      for (const [key, cell] of Object.entries(sheet.cells)) {
        if (cell.input.startsWith('=')) continue;
        const old = scalar(cell.input);
        if (typeof old !== 'string') continue;
        const value = edit.line(old, sheet.name + ' · ' + key);
        if (value !== old)
          cell.input =
            cell.input.startsWith("'") || /^[=']/.test(value) || typeof scalar(value) !== 'string'
              ? "'" + value
              : value;
      }
    }
    if (edit.count && book.sheets.some((s) => s.pivot)) {
      const { calculate } = await import('../../sheets/formulas');
      const { buildPivot } = await import('../../sheets/pivot');
      const results = calculate(book);
      for (const [i, s] of book.sheets.entries())
        if (s.pivot) book.sheets[i] = buildPivot(book, s.pivot, results, s.id);
    }
    const data = JSON.stringify({ ...book, id, name });
    readNative(data);
    return data;
  }
  const { readDeck } = await import('../../slides/model');
  const { currentRuns } = await import('../../converter/richText');
  const deck = readDeck(raw);
  for (const [i, slide] of deck.slides.entries()) {
    const label = 'Slide ' + (i + 1);
    slide.notes = edit.line(slide.notes, label + ' notes');
    for (const item of slide.items) {
      if (item.kind === 'text') {
        const runs = currentRuns(item);
        if (runs) {
          edit.rich(runs, label);
          item.text = runs.map((r) => r.text).join('');
          item.runs = runs.filter((r) => r.text);
          if (!item.runs.length) delete item.runs;
        } else item.text = edit.line(item.text, label);
      }
      if (item.kind === 'table' && item.rows)
        item.rows = item.rows.map((row, j) =>
          row.map((t) => edit.line(t, label + ' · Row ' + (j + 1))),
        );
    }
  }
  const data = JSON.stringify({ ...deck, id, name });
  readDeck(data);
  return data;
}
