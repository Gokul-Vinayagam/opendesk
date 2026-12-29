import MergeProjects from './MergeProjects';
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
  const [fields, setFields] = useState(''),
    [clean, strip] = useState(false),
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
          aria-label={t('Template source')}
          disabled={busy}
          value={id}
          onChange={(e) => {
            pick(e.target.value);
            setFields('');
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
      <details>
        <summary>Fill template fields</summary>
        <p>
          Use {'{{Name}}'} in Writer text and headers, slide text and notes, or unprotected
          worksheet labels. Enter Name=Value on each line. Formulas and protected sheets stay
          unchanged. Leave blank to copy as is.
        </p>
        <button
          disabled={!id || busy}
          onClick={async () => {
            lock(true);
            try {
              const { discoverFields } = await import('./projectText');
              const next = await discoverFields(id, fields);
              setFields(next.result);
              say(next.count + ' new fields found. Enter a value after each equals sign.');
            } catch (e) {
              say(e instanceof Error ? e.message : 'Check the project.');
            } finally {
              lock(false);
            }
          }}
        >
          {t('Find template fields')}
        </button>
        <label>
          Template values
          <textarea
            rows={4}
            maxLength={12000}
            disabled={busy}
            placeholder="Name=Priya"
            value={fields}
            onChange={(e) => setFields(e.target.value)}
          />
        </label>
      </details>
      {id && <MergeProjects key={id} id={id} name={name} clean={clean} list={list} />}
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
            const f = await fromLocalTemplate(id, name.trim(), clean, fields);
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
