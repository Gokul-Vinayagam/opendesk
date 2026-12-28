import { useRef, useState } from 'react';
import { renameSheet } from './operations';
import { uniqueSheetName, type Book, type Sheet } from './model';
export default function SheetTabs({
  book,
  sheet,
  select,
  change,
  act,
  add,
}: {
  book: Book;
  sheet: Sheet;
  select: (id: string) => void;
  change: (fn: (b: Book) => Book) => void;
  act: (fn: () => void) => void;
  add: () => void;
}) {
  const [name, setName] = useState(''),
    dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <div className="sheet-tabs" role="tablist" aria-label="Worksheets">
        {book.sheets.map((s) => (
          <button
            role="tab"
            aria-selected={s.id === sheet.id}
            key={s.id}
            onClick={() => select(s.id)}
          >
            {s.name}
          </button>
        ))}
        <button disabled={book.structureLocked} onClick={add}>
          + Sheet
        </button>
      </div>
      <details className="sheets-sheet-options">
        <summary>Worksheet settings</summary>
        <div className="sheets-tools">
          <label>
            Worksheet name
            <input
              value={name}
              placeholder={sheet.name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <button
            disabled={book.structureLocked}
            onClick={() => act(() => change((b) => renameSheet(b, sheet.id, name)))}
          >
            Rename sheet
          </button>
          <button
            disabled={book.structureLocked}
            onClick={() =>
              act(() =>
                change((b) => ({
                  ...b,
                  sheets: [
                    ...b.sheets,
                    {
                      ...structuredClone(sheet),
                      id: crypto.randomUUID(),
                      name: uniqueSheetName(b, 'Copy '),
                    },
                  ],
                })),
              )
            }
          >
            Duplicate sheet
          </button>
          <button
            disabled={book.structureLocked || book.sheets.length === 1}
            onClick={() => dialog.current?.showModal()}
          >
            Delete sheet
          </button>
          <button
            disabled={!!sheet.pivot}
            onClick={() =>
              change((b) => ({
                ...b,
                sheets: b.sheets.map((s) =>
                  s.id === sheet.id ? { ...s, protected: !s.protected } : s,
                ),
              }))
            }
          >
            {sheet.protected ? 'Unprotect sheet' : 'Protect sheet'}
          </button>
        </div>
        <p>
          Protection prevents accidental edits; it is not encryption or access control. Deleted
          sheets can be restored with Undo.
        </p>
      </details>
      <dialog ref={dialog} className="confirm-dialog" aria-labelledby="delete-sheet-title">
        <h2 id="delete-sheet-title">Delete {sheet.name}?</h2>
        <p>References to this sheet will show errors. Undo can restore it.</p>
        <button autoFocus onClick={() => dialog.current?.close()}>
          Cancel
        </button>
        <button
          onClick={() => {
            act(() => change((b) => ({ ...b, sheets: b.sheets.filter((s) => s.id !== sheet.id) })));
            dialog.current?.close();
          }}
        >
          Delete worksheet
        </button>
      </dialog>
    </>
  );
}
