import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, FolderSync, MessagesSquare, NotebookText, Blocks } from 'lucide-react';
import Assistant from './Assistant';
import Live from './Live';
import Sync from './Sync';
import './workbench.css';
const tabs = [
  ['assist', 'Offline assistant', NotebookText],
  ['notes', 'Live notes', MessagesSquare],
  ['sync', 'Folder sync', FolderSync],
  ['extensions', 'Extensions', Blocks],
] as const;
export default function Workbench() {
  const [params] = useSearchParams();
  const active = tabs.find((t) => t[0] === params.get('tools')) ?? tabs[0];
  const [text, set] = useState('');
  return (
    <div className="content desk-tools">
      <Link to="/">
        <ArrowLeft size={16} /> Back to files
      </Link>
      <h1>Workbench</h1>
      <nav aria-label="Workbench tools">
        {tabs.map(([key, label, Icon]) => (
          <Link
            key={key}
            aria-current={active[0] === key ? 'page' : undefined}
            to={'/?tools=' + key}
          >
            <Icon size={19} />
            {label}
          </Link>
        ))}
      </nav>
      <section>
        <h2>{active[1]}</h2>
        {active[0] === 'notes' ? (
          <Live />
        ) : active[0] === 'sync' ? (
          <Sync />
        ) : (
          <Assistant
            key={active[0]}
            text={text}
            set={set}
            extensions={active[0] === 'extensions'}
          />
        )}
      </section>
    </div>
  );
}
