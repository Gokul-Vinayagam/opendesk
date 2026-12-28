import { useState } from 'react';
import PivotPanel from './PivotPanel';
import { RefreshCw } from 'lucide-react';
import { runPivot } from './runPivot';
import type { useSheetEditor } from './useSheetEditor';
type Editor = ReturnType<typeof useSheetEditor>;
export default function PivotSummary({ editor }: { editor: Editor }) {
  const [editing, setEditing] = useState(false);
  const sheet = editor.sheet!,
    spec = sheet.pivot!;
  const source = editor.book!.sheets.find((s) => s.id === spec.source);
  return (
    <>
      {' '}
      <section className="pivot-summary sheets-tools" aria-label="Linked pivot">
        <div>
          <strong>
            {spec.metric[0].toUpperCase() + spec.metric.slice(1)} ·{' '}
            {source ? source.name + '!' + spec.range : 'Missing source'}
          </strong>
          <small>
            {source
              ? 'Refresh after source changes.'
              : 'Undo source deletion or detach to keep these values.'}{' '}
            {spec.filtered ? 'Uses source filters.' : ''}
          </small>
        </div>
        <button disabled={!source || editor.busy} onClick={() => runPivot(editor, spec, sheet.id)}>
          <RefreshCw size={15} aria-hidden />
          Refresh pivot
        </button>
        {source && (
          <button
            disabled={editor.busy}
            aria-expanded={editing}
            onClick={() => setEditing(!editing)}
          >
            {editing ? 'Close settings' : 'Edit pivot'}
          </button>
        )}
        {source && (
          <button
            onClick={() => {
              editor.setActive(source.id);
              editor.select(spec.range);
            }}
          >
            View source
          </button>
        )}
        <button
          disabled={editor.busy}
          onClick={() =>
            editor.act(() =>
              editor.change((b) => ({
                ...b,
                sheets: b.sheets.map((s) =>
                  s.id === sheet.id ? { ...s, protected: false, pivot: undefined } : s,
                ),
              })),
            )
          }
        >
          Detach to edit
        </button>
      </section>
      {editing && source && (
        <div className="sheets-panel pivot-edit">
          <PivotPanel
            initial={spec}
            sheet={source}
            selection={spec.range}
            act={editor.act}
            create={(next) => {
              runPivot(editor, next, sheet.id);
              setEditing(false);
            }}
          />
        </div>
      )}
    </>
  );
}
