import { useWords } from '../lib/locale';
import { useEffect, useRef } from 'react';
export default function ConfirmDialog({
  name,
  onCancel,
  onConfirm,
}: {
  name: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const t = useWords();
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
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-title"
        aria-describedby="delete-description"
        className="confirm-dialog"
        onKeyDown={(event) => {
          if (event.key !== 'Tab') return;
          const items = [cancel.current, document.getElementById('confirm-delete')];
          const next = event.shiftKey ? items[0] : items[1];
          if (
            (event.shiftKey && document.activeElement === items[0]) ||
            (!event.shiftKey && document.activeElement === items[1])
          ) {
            event.preventDefault();
            (event.shiftKey ? items[1] : items[0])?.focus();
          } else if (next && !items.includes(document.activeElement as HTMLElement)) {
            event.preventDefault();
            next.focus();
          }
        }}
      >
        <h2 id="delete-title">{t('Delete this file?')}</h2>
        <p id="delete-description">
          “{name}”{' '}
          {t(
            'will move to Workbench → Recovery on this device. Delete it there to remove the file and its saved versions permanently.',
          )}
        </p>
        <div className="dialog-actions">
          <button ref={cancel} className="secondary-button" onClick={onCancel}>
            {t('Cancel')}
          </button>
          <button id="confirm-delete" className="primary-button" onClick={onConfirm}>
            {t('Delete file')}
          </button>
        </div>
      </div>
    </div>
  );
}
