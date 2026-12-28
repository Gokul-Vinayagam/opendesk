import { StudioMark } from '../../components/Suite';
import AppearanceButton from '../../components/AppearanceButton';
import { Link } from 'react-router-dom';
import { ArrowLeft, Copy, Play, Save } from 'lucide-react';
import type { ReactNode } from 'react';
export default function DeckHeader({
  name,
  rename,
  status,
  save,
  saveCopy,
  busy,
  present,
  children,
}: {
  name: string;
  rename: (v: string) => void;
  status: string;
  save: () => void;
  saveCopy: () => void;
  busy: boolean;
  present?: () => void;
  children: ReactNode;
}) {
  return (
    <header className="deck-head">
      <Link to="/" title="All files" aria-label="All files">
        <ArrowLeft size={20} />
      </Link>
      <StudioMark app="slides" />
      <label className="deck-name">
        <input
          aria-label="Presentation name"
          value={name}
          onChange={(e) => rename(e.target.value)}
        />
      </label>
      <span aria-label="Presentation save status" role="status">
        {status}
      </span>
      <button title="Save" aria-label="Save" onClick={save}>
        <Save size={18} />
      </button>
      <button title="Save copy" aria-label="Save copy" disabled={busy} onClick={saveCopy}>
        <Copy size={18} />
      </button>
      {children}
      <AppearanceButton />
      <button
        className="primary-button"
        disabled={!present}
        title={present ? 'Present' : 'Unhide a slide in Show to present'}
        onClick={present}
      >
        <Play size={16} />
        Present
      </button>
    </header>
  );
}
