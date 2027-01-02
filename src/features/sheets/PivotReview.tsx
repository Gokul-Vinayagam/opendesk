import { lazy, Suspense, useState } from 'react';
import { sheetTask } from './client';
import { useWords } from '../../lib/locale';
import type { useSheetEditor } from './useSheetEditor';
const RowAudit = lazy(() => import('../workbench/RowAudit'));
export default function PivotReview({ editor }: { editor: ReturnType<typeof useSheetEditor> }) {
  const { book, sheet, selection: cell } = editor;
  const t = useWords();
  const [result, set] = useState<{
    book: typeof book;
    cell: string;
    id: string;
    rows: string[][];
  }>();
  if (!book || !sheet) return null;
  const rows =
    result?.book === book && result.cell === cell && result.id === sheet.id
      ? result.rows
      : undefined;
  if (rows)
    return (
      <div style={{ maxWidth: '100%', overflowWrap: 'anywhere' }}>
        <button onClick={() => set(undefined)}>{t('Close row review')}</button>
        <p>
          {cell} · {rows.length - 1} matching records. First column identifies the original source
          row.
        </p>
        <Suspense fallback={<p>Loading…</p>}>
          <RowAudit rows={rows} header={1} />
        </Suspense>
      </div>
    );
  return (
    <button
      disabled={editor.busy}
      onClick={() =>
        editor.run(async (signal) => {
          const data = await sheetTask<string[][]>(
            { mode: 'reviewPivot', book, sheetId: sheet.id, cell },
            signal,
          );
          signal.throwIfAborted();
          set({ book, cell, id: sheet.id, rows: data });
        })
      }
    >
      {t('Review pivot records')}
    </button>
  );
}
