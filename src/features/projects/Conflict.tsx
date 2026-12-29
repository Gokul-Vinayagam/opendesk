import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { fileRoute } from '../../lib/fileRoute';
import { useWords } from '../../lib/locale';
import type { Fork } from './useProject';
import './conflict.css';
const Compare = lazy(() => import('./Compare'));
export default function Conflict({ fork, ready }: { fork?: Fork; ready: boolean }) {
  const [open, show] = useState(false),
    t = useWords();
  if (!fork) return null;
  return (
    <div className="project-conflict">
      <strong role="alert">{t('Saved a conflict copy')}</strong>
      <span>
        The original changed or was removed. Edits here now save to {fork.copy.name}. Open the copy
        before refreshing.
      </span>
      <Link to={fileRoute(fork.copy)}>{t('Open saved copy')}</Link>
      <button disabled={!ready} onClick={() => show(true)}>
        {t('Compare versions')}
      </button>
      {open && (
        <Suspense fallback={<span role="status">Preparing comparison…</span>}>
          <Compare key={fork.copy.revision} fork={fork} close={() => show(false)} />
        </Suspense>
      )}
    </div>
  );
}
