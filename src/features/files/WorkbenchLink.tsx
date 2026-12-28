import { Link } from 'react-router-dom';
import { Blocks } from 'lucide-react';
import { onIntent } from '../../app/intent';
import { useWords } from '../../lib/locale';
export default function WorkbenchLink() {
  const t = useWords();
  return (
    <div className="desk-utilities">
      <Link
        className="secondary-button"
        to="/?tools=assist"
        {...onIntent(() => import('../workbench/Workbench'))}
        title="Offline assistant, live notes, folder sync and extensions"
      >
        <Blocks size={16} aria-hidden /> {t('Workbench')}
      </Link>
      <span>
        {t('Offline assistant')} · {t('Recovery')} · {t('Split view')} · {t('Folder sync')}
      </span>
    </div>
  );
}
