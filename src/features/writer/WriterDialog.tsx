import { useEffect, useRef, type ReactNode } from 'react';
export default function WriterDialog({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="writer-dialog"
      aria-labelledby="writer-dialog-title"
      onCancel={close}
    >
      <h2 id="writer-dialog-title">{title}</h2>
      {children}
      <button className="secondary-button" onClick={close}>
        Close
      </button>
    </dialog>
  );
}
