import { useWords } from '../lib/locale';
import { onIntent, studiosOnDemand } from '../app/intent';
import { ArrowUpRight, FolderOpen } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import { studios, studioKeys, type Studio } from './studios';
export function StudioMark({ app }: { app: Studio }) {
  const Icon = studios[app][2];
  return (
    <span className={'studio-mark mark-' + app} aria-hidden>
      <Icon size={22} strokeWidth={1.8} />
    </span>
  );
}
export function Launchers() {
  const t = useWords();
  return (
    <nav className="suite-grid" aria-label="Open a workspace">
      {studioKeys.map((key) => (
        <Link key={key} {...onIntent(studiosOnDemand[key])} to={'/' + key + '/'}>
          <ArrowUpRight className="launch-arrow" aria-hidden size={16} />
          <StudioMark app={key} />
          <strong>{t(studios[key][0])}</strong>
          <small>{t(studios[key][1])}</small>
        </Link>
      ))}
    </nav>
  );
}
export function StudioTitle({ app, children }: { app: Studio; children: string }) {
  return (
    <div className="suite-title">
      <StudioMark app={app} />
      <div>
        <h1>{studios[app][0]}</h1>
        <p>{children}</p>
      </div>
    </div>
  );
}
export function DropTarget({
  onClick,
  title,
  children,
  disabled,
}: {
  onClick: () => void;
  title: string;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button type="button" className="suite-drop" onClick={onClick} disabled={disabled}>
      <span aria-hidden>
        <FolderOpen size={30} />
      </span>
      <strong>{title}</strong>
      <small>{children}</small>
    </button>
  );
}
