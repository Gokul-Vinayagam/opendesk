import { useEffect, useRef } from 'react';
import { useBlocker } from 'react-router-dom';
export default function OcrGuard({
  pending,
  cancel,
  retry,
}: {
  pending: boolean;
  cancel: () => void;
  retry: () => Promise<void>;
}) {
  const blocker = useBlocker(pending);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (pending) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [pending]);
  useEffect(() => {
    if (blocker.state === 'blocked') dialog.current?.showModal();
    else dialog.current?.close();
  }, [blocker.state]);
  return (
    <dialog
      className="confirm-dialog"
      ref={dialog}
      aria-labelledby="ocr-leave-title"
      onCancel={() => blocker.state === 'blocked' && blocker.reset()}
    >
      <h2 id="ocr-leave-title">Work is still in progress</h2>
      <p>
        Stay to finish processing or saving. Stop and save keeps completed pages and your latest
        corrections before leaving.
      </p>
      <div className="dialog-actions">
        <button
          className="secondary-button"
          autoFocus
          onClick={() => blocker.state === 'blocked' && blocker.reset()}
        >
          Stay
        </button>
        <button
          className="primary-button"
          onClick={() => {
            cancel();
            void retry()
              .then(() => {
                if (blocker.state === 'blocked') blocker.proceed();
              })
              .catch(() => {
                if (blocker.state === 'blocked') blocker.reset();
              });
          }}
        >
          Stop and save
        </button>
      </div>
    </dialog>
  );
}
