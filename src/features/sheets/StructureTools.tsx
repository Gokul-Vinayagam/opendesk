import { useRef } from 'react';
import { position, type Book } from './model';
import { sheetTask } from './client';
export default function StructureTools({
  book,
  sheetId,
  selection,
  change,
  run,
}: {
  book: Book;
  sheetId: string;
  selection: string;
  change: (fn: (b: Book) => Book) => void;
  run: (fn: (signal: AbortSignal) => Promise<void>) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    axis = useRef<'row' | 'column'>('row');
  const alter = (kind: 'row' | 'column', remove: boolean) =>
    run(async (signal) => {
      const p = position(selection.split(':')[0]);
      const next = await sheetTask<Book>(
        { mode: 'structure', book, sheetId, axis: kind, index: kind === 'row' ? p.r : p.c, remove },
        signal,
      );
      signal.throwIfAborted();
      change((current) => {
        if (current !== book)
          throw new Error('Workbook changed during the operation. Retry the structural edit.');
        return next;
      });
    });
  return (
    <>
      <div className="sheets-tools">
        {(['row', 'column'] as const).map((kind) => (
          <span key={kind}>
            <button onClick={() => alter(kind, false)}>Insert {kind} before</button>
            <button
              onClick={() => {
                axis.current = kind;
                dialog.current?.showModal();
              }}
            >
              Delete {kind}
            </button>
          </span>
        ))}
      </div>
      <dialog ref={dialog} className="confirm-dialog" aria-labelledby="sheet-structure-title">
        <h2 id="sheet-structure-title">Delete the selected row or column?</h2>
        <p>Cells in it will be removed and references adjusted. Undo restores the change.</p>
        <button autoFocus onClick={() => dialog.current?.close()}>
          Cancel
        </button>
        <button
          onClick={() => {
            dialog.current?.close();
            alter(axis.current, true);
          }}
        >
          Delete and adjust references
        </button>
      </dialog>
    </>
  );
}
