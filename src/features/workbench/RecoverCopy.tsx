import BackupCompare from './BackupCompare';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { StoredFile } from '../../lib/storage';
import { fileRoute } from '../../lib/fileRoute';
import { useWords } from '../../lib/locale';
import { recoverFile, recoveredName } from './recoverFile';
export default function RecoverCopy({ files, close }: { files: StoredFile[]; close: () => void }) {
  const entries = files.filter((f) => !f.id.startsWith('ocr-asset.'));
  const [index, choose] = useState(0),
    [name, rename] = useState(() => (entries.length ? recoveredName(entries[0]) : '')),
    [busy, lock] = useState(false),
    [saved, link] = useState(''),
    [error, warn] = useState(''),
    [clean, strip] = useState(false),
    [fields, fill] = useState('');
  const t = useWords(),
    item = entries[index],
    native = /\.(opendoc|opensheet|openslides)$/i.test(item?.name ?? '');
  async function restore() {
    lock(true);
    warn('');
    link('');
    try {
      link(fileRoute(await recoverFile(files, item.id, name.trim(), clean, fields)));
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Cannot restore this entry.');
    } finally {
      lock(false);
    }
  }
  return (
    <fieldset disabled={busy}>
      <legend>{t('Restore a separate copy')}</legend>
      <BackupCompare files={files} />
      <p>
        Choose one version. Existing files, collections and settings stay unchanged. Linked files
        must already be present.
      </p>
      <label>
        Backup entry
        <select
          value={index}
          onChange={(e) => {
            const n = Number(e.target.value);
            choose(n);
            rename(recoveredName(entries[n]));
            link('');
            warn('');
            strip(false);
            fill('');
          }}
        >
          {entries.map((f, i) => (
            <option key={f.id} value={i}>
              {f.name} · {new Date(f.updatedAt).toLocaleString()}
            </option>
          ))}
        </select>
      </label>
      {item && (
        <>
          <label>
            New name without extension
            <input maxLength={80} value={name} onChange={(e) => rename(e.target.value)} />
          </label>
          {native && (
            <details>
              <summary>Reuse as a template</summary>
              <label>
                <input type="checkbox" checked={clean} onChange={(e) => strip(e.target.checked)} />
                {t('Exclude comments, speaker notes and attachments')}
              </label>
              <label>
                Fill placeholders, one Name=Value per line
                <textarea maxLength={60000} value={fields} onChange={(e) => fill(e.target.value)} />
              </label>
            </details>
          )}
          <button disabled={!name.trim()} onClick={() => void restore()}>
            {t('Restore a separate copy')}
          </button>
        </>
      )}
      {saved && (
        <Link to={saved} target="_blank" rel="noopener">
          Open restored copy
        </Link>
      )}
      <button onClick={close}>Close backup</button>
      {error && <p role="alert">{error}</p>}
    </fieldset>
  );
}
