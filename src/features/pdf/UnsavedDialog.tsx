import { useEffect, useRef } from 'react';
export default function UnsavedDialog({
  onSave,
  onDiscard,
  onCancel,
  busy,
}: {
  onSave?: () => void;
  onDiscard: () => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cancel.current?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onCancel]);
  return (
    <div className="dialog-backdrop">
      <div
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="unsaved-title"
        aria-describedby="unsaved-description"
        onKeyDown={(event) => {
          if (event.key !== 'Tab') return;
          const actions = Array.from(
            event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
          );
          const first = actions[0];
          const last = actions[actions.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }}
      >
        <h2 id="unsaved-title">Unsaved changes</h2>
        <p id="unsaved-description">
          {onSave
            ? 'Save your PDF changes before leaving this page?'
            : 'Cancel to finish your sanitized copy, or discard the marked areas.'}
        </p>
        <div className="dialog-actions">
          <button ref={cancel} className="secondary-button" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button className="secondary-button" onClick={onDiscard} disabled={busy}>
            Discard
          </button>
          {onSave && (
            <button className="primary-button" onClick={onSave} disabled={busy}>
              Save
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
