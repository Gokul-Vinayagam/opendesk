import { useWords } from '../../lib/locale';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Recovery from './Recovery';
import DraftRoom from './DraftRoom';
import Split from './Split';
import {
  FilePenLine,
  History,
  Columns2,
  ArrowLeft,
  FolderSync,
  MessagesSquare,
  NotebookText,
  Blocks,
} from 'lucide-react';
import Assistant from './Assistant';
import Live from './Live';
import Sync from './Sync';
import './workbench.css';
const tabs = [
  ['assist', 'Offline assistant', NotebookText],
  ['notes', 'Live notes', MessagesSquare],
  ['draft', 'Shared draft', FilePenLine],
  ['sync', 'Folder sync', FolderSync],
  ['extensions', 'Extensions', Blocks],
  ['recovery', 'Recovery', History],
  ['split', 'Split view', Columns2],
] as const;
export default function Workbench() {
  const t = useWords();
  const [params] = useSearchParams();
  const active = tabs.find((t) => t[0] === params.get('tools')) ?? tabs[0];
  const [text, set] = useState('');
  return (
    <div className="content desk-tools">
      <Link to="/">
        <ArrowLeft size={16} /> {t('Back to files')}
      </Link>
      <h1>{t('Workbench')}</h1>
      <nav aria-label="Workbench tools">
        {tabs.map(([key, label, Icon]) => (
          <Link
            key={key}
            aria-current={active[0] === key ? 'page' : undefined}
            to={'/?tools=' + key}
          >
            <Icon size={19} />
            {t(label)}
          </Link>
        ))}
      </nav>
      <section>
        <h2>{t(active[1])}</h2>
        {active[0] === 'draft' ? (
          <DraftRoom />
        ) : active[0] === 'recovery' ? (
          <Recovery />
        ) : active[0] === 'split' ? (
          <Split />
        ) : active[0] === 'notes' ? (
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
