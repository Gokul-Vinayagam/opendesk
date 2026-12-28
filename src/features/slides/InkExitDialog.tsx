import { useEffect, useRef } from 'react';
export default function InkExitDialog({
  cancel,
  discard,
}: {
  cancel: () => void;
  discard: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label="Unsaved presentation ink"
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        cancel();
      }}
    >
      <p>Ink could not be saved. Cancel to save an annotated copy, or discard this unsaved ink.</p>
      <button autoFocus onClick={cancel}>
        Cancel
      </button>
      <button onClick={discard}>Discard unsaved ink and exit</button>
    </dialog>
  );
}
