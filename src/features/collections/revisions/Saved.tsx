import { Link } from 'react-router-dom';
import { useWords } from '../../../lib/locale';
import { fileRoute } from '../../../lib/fileRoute';
import type { FileInfo } from '../../../lib/storage';
import type { Ready } from './batch';
export default function Saved({
  rows,
  copies,
  room,
}: {
  rows: Ready[];
  copies: FileInfo[];
  room?: string;
}) {
  const t = useWords();
  return (
    <>
      <p role="status">
        Saved {copies.length} copies. Originals unchanged. Close to use ZIP with the new selection.
      </p>
      {room && (
        <Link to={'/?tools=draft&room=' + encodeURIComponent(room)}>{t('Open review draft')}</Link>
      )}
      <ul className="rev-links">
        {copies.map((f, i) => (
          <li key={f.id}>
            <Link to={fileRoute(f)}>{f.name}</Link>
            <Link to="/?tools=split" state={{ pair: [f.id, rows[i].source.id] }}>
              {t('Split view')}
            </Link>
            <Link to="/?tools=sync" state={{ copy: f.id }}>
              {t('Folder sync')}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
