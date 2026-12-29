import { useState } from 'react';
import { Link } from 'react-router-dom';
import { type FileInfo } from '../../lib/storage';
import { fileRoute } from '../../lib/fileRoute';
import { useWords } from '../../lib/locale';
import { fromLocalTemplate } from './templateFile';
export default function TemplateCopy({
  list,
  add,
}: {
  list: FileInfo[];
  add: (file: FileInfo) => void;
}) {
  const t = useWords();
  const [clean, strip] = useState(false),
    [id, pick] = useState(''),
    [name, set] = useState(''),
    [busy, lock] = useState(false),
    [msg, say] = useState(''),
    [saved, save] = useState<FileInfo>();
  const sources = list.filter((f) => /\.(opendoc|opensheet|openslides)$/i.test(f.name));
  return (
    <details>
      <summary>{t('Use a file as a template')}</summary>
      <p>
        Start from the latest saved Writer, Sheets or Slides project. By default the new project
        keeps all content and links, including comments and notes. Save the original before copying.
      </p>
      <label>
        {t('Template source')}
        <select
          disabled={busy}
          value={id}
          onChange={(e) => {
            pick(e.target.value);
            save(undefined);
            say('');
          }}
        >
          <option value="">Choose a project</option>
          {sources.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t('New project name')}
        <input disabled={busy} value={name} onChange={(e) => set(e.target.value)} maxLength={80} />
      </label>
      <label>
        <input
          disabled={busy}
          type="checkbox"
          checked={clean}
          onChange={(e) => strip(e.target.checked)}
        />
        {t('Exclude comments, speaker notes and attachments')}
      </label>
      {clean && (
        <p>Review the copy before sharing. Links, tracked edits and embedded content remain.</p>
      )}
      <button
        disabled={!id || !name.trim() || busy}
        onClick={async () => {
          lock(true);
          say('');
          save(undefined);
          try {
            const f = await fromLocalTemplate(id, name.trim(), clean);
            save(f);
            add(f);
            set('');
          } catch (e) {
            say(e instanceof Error ? e.message : 'Cannot open template.');
          } finally {
            lock(false);
          }
        }}
      >
        {t('Create project')}
      </button>
      {saved && (
        <Link to={fileRoute(saved)} target="_blank" rel="noopener">
          {t('Open and edit')} · {saved.name}
        </Link>
      )}
      {msg && <p role="alert">{msg}</p>}
    </details>
  );
}
