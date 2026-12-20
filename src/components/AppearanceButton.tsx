import { useRef } from 'react';
import { Palette, X } from 'lucide-react';
import Appearance from '../features/settings/Appearance';
export default function AppearanceButton() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        className="icon-button appearance-open"
        title="Appearance"
        aria-label="Appearance"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <Palette size={19} aria-hidden />
      </button>
      <dialog
        className="appearance-popup"
        ref={dialog}
        aria-label="Workspace appearance"
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <div>
          <header>
            <h2>Appearance</h2>
            <button
              className="icon-button"
              title="Close appearance"
              aria-label="Close appearance"
              onClick={() => dialog.current?.close()}
            >
              <X size={19} />
            </button>
          </header>
          <p>Applies across OpenDesk on this device.</p>
          <Appearance />
        </div>
      </dialog>
    </>
  );
}
