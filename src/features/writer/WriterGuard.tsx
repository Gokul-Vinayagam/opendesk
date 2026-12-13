import { useEffect, useRef } from 'react';
import { useBlocker } from 'react-router-dom';
export default function WriterGuard({
  pending,
  flush,
  cancel,
}: {
  pending: boolean;
  flush: () => Promise<void>;
  cancel: () => void;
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
      ref={dialog}
      className="confirm-dialog"
      aria-labelledby="writer-guard-title"
      onCancel={() => blocker.state === 'blocked' && blocker.reset()}
    >
      <h2 id="writer-guard-title">Save before leaving?</h2>
      <p>
        Changes or processing are still pending. Save finishes local changes and stops the active
        operation before leaving.
      </p>
      <div className="dialog-actions">
        <button autoFocus onClick={() => blocker.state === 'blocked' && blocker.reset()}>
          Cancel
        </button>
        <button
          onClick={() => {
            cancel();
            if (blocker.state === 'blocked') blocker.proceed();
          }}
        >
          Leave without waiting
        </button>
        <button
          className="primary-button"
          onClick={() => {
            cancel();
            void flush()
              .then(() => {
                if (blocker.state === 'blocked') blocker.proceed();
              })
              .catch(() => {});
          }}
        >
          Save and leave
        </button>
      </div>
    </dialog>
  );
}
