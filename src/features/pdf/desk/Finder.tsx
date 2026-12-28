import { Search, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { tabs, available } from './tabs';
import { FileTools } from './FileTools';
import type { Studio } from '../useStudio';

const synonyms: Record<string, string> = {
  'PDF to Word': 'docx',
  'PDF to Excel': 'spreadsheet xlsx',
  'PDF to PPT': 'slides powerpoint pptx',
  'PDF to image': 'png zip',
  'Photo to PDF': 'picture jpg jpeg png webp',
  Encrypt: 'password protection',
  'Mark for redaction': 'erase remove text',
  'Straighten pages': 'deskew',
  'Bates numbering': 'case numbers',
  'Smart enhance': 'contrast',
  Collage: 'n-up',
  'Find and replace': 'search',
  'Sign with certificate': 'digital signature',
  Shapes: 'arrows lines rectangle circle',
  Draw: 'freehand ink',
  'Add bookmark': 'outline',
};
type Props = {
  s: Studio;
  home: string[];
  command: (name: string) => ReactNode;
  reveal: (tab: string) => void;
};
export default function Finder({ s, home, command, reveal }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, change] = useState('');
  const [active, activate] = useState(false);
  function open() {
    if (
      !dialog.current ||
      document.querySelector('dialog[open], [role="alertdialog"]') ||
      dialog.current.closest('fieldset:disabled')
    )
      return;
    change('');
    activate(true);
    dialog.current.showModal();
    dialog.current.querySelector('input')?.focus();
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.altKey && e.code === 'Slash') {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const names = new Map<string, string>();
  if (active)
    for (const [tab, groups] of Object.entries(tabs)) {
      for (const name of tab === 'Home' ? home : groups.flat()) {
        const label = name + ' ' + tab + ' ' + (synonyms[name] ?? '');
        if (
          available(name) &&
          query
            .trim()
            .toLowerCase()
            .split(/\s+/)
            .every((word) => label.toLowerCase().includes(word))
        )
          names.set(name, tab);
      }
    }
  return (
    <>
      <button
        title="Find PDF tool (Alt + /)"
        aria-label="Find PDF tool"
        aria-haspopup="dialog"
        onClick={open}
      >
        <Search size={17} />
      </button>
      <dialog
        className="desk-finder"
        aria-label="Find PDF tool"
        ref={dialog}
        onClose={() => activate(false)}
      >
        <div>
          <Search size={18} />
          <input
            type="search"
            aria-label="Search PDF tools"
            placeholder="Search tools, e.g. watermark"
            value={query}
            onChange={(e) => change(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                dialog.current?.querySelector<HTMLElement>('li :is(button,a)')?.click();
              }
            }}
          />
          <button
            title="Close"
            aria-label="Close tool search"
            onClick={() => dialog.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        {active && (
          <>
            <FileTools s={s} />
            {!names.size && <p role="status">No matching PDF tools.</p>}
            <ul>
              {Array.from(names, ([name, tab]) => (
                <li
                  key={name}
                  onClickCapture={(e) => {
                    if (!(e.target instanceof Element && e.target.closest('a,button'))) return;
                    dialog.current?.close();
                    reveal(tab);
                  }}
                >
                  {command(name)}
                  <small>{tab}</small>
                </li>
              ))}
            </ul>
          </>
        )}
      </dialog>
    </>
  );
}
