import { sheetTask } from './client';
import type { Sheet } from './model';
import type { PivotSpec } from './pivot';
import type { useSheetEditor } from './useSheetEditor';
type Editor = ReturnType<typeof useSheetEditor>;
export function runPivot(editor: Editor, spec: PivotSpec, id?: string) {
  const book = editor.book!;
  editor.run(async (signal) => {
    const result = await sheetTask<Sheet>(
      { mode: 'pivot', book, pivot: spec, sheetId: id },
      signal,
    );
    signal.throwIfAborted();
    editor.change((current) => {
      if (current !== book)
        throw new Error('Workbook changed during calculation. Run the pivot again.');
      return {
        ...current,
        sheets: id
          ? current.sheets.map((s) => (s.id === id ? result : s))
          : [...current.sheets, result],
      };
    });
    editor.setActive(result.id);
    editor.select('A1');
    editor.setTab('Home');
  });
}
