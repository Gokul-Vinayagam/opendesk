import { reviewBook, type Report } from '../workbench/auditBook';
import { drillRows, reviewPivot } from './pivotTrace';
import { trials, type Trial } from './desk/trials';
import { buildPivot, type PivotSpec } from './pivot';
import { alterStructure } from './structure';
import { calculate, functionNames } from './formulas';
import { importBook, exportBook } from './io';
import type { Book } from './model';
self.onmessage = ({
  data,
}: MessageEvent<{
  mode: string;
  report: Report;
  cell: string;
  trial: Trial;
  pivot: PivotSpec;
  sheetId: string;
  axis: 'row' | 'column';
  index: number;
  remove: boolean;
  book: Book;
  data: ArrayBuffer;
  name: string;
  format: string;
  formulaText: boolean;
  valuesOnly: boolean;
  linked?: boolean;
}>) => {
  try {
    if (data.mode === 'reviewBook') postMessage({ result: reviewBook(data.report) });
    else if (data.mode === 'reviewPivot')
      postMessage({
        result: reviewPivot(data.book, data.sheetId, data.cell, calculate(data.book)),
      });
    else if (data.mode === 'drill')
      postMessage({ result: drillRows(data.book, data.sheetId, data.cell, calculate(data.book)) });
    else if (data.mode === 'trial') postMessage({ result: trials(data.book, data.trial) });
    else if (data.mode === 'pivot')
      postMessage({
        result: buildPivot(data.book, data.pivot, calculate(data.book), data.sheetId),
      });
    else if (data.mode === 'structure')
      postMessage({
        result: alterStructure(data.book, data.sheetId, data.axis, data.index, data.remove),
      });
    else if (data.mode === 'import') postMessage({ result: importBook(data.data, data.name) });
    else if (data.mode === 'calculate')
      postMessage({ result: { values: calculate(data.book), functions: functionNames } });
    else
      postMessage({
        result: exportBook(
          data.book,
          calculate(data.book),
          data.format,
          data.formulaText,
          data.valuesOnly,
          data.linked,
        ),
      });
  } catch (e) {
    postMessage({
      error: e instanceof Error ? e.message : 'Workbook operation failed. Originals are unchanged.',
    });
  }
};
