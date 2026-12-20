import { useEffect, useRef, useState, type ReactNode } from 'react';
export default function WriterMenu({
  title,
  icon,
  children,
  kind,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
  kind: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (e.target instanceof Node && !ref.current?.contains(e.target)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        ref.current?.querySelector('button')?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  return (
    <div className={'w-menu ' + kind} ref={ref}>
      <button
        className="w-trigger"
        aria-label={title}
        title={title}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {icon}
      </button>
      {open && (
        <div
          className="w-popover"
          role="group"
          aria-label={title}
          onClick={(e) => {
            if (e.target instanceof Element && e.target.closest('button,a')) setOpen(false);
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}
