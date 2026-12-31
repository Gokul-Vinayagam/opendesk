import { projectType } from '../ocr/types';
import { limit, digest, snapshot } from './snapshot';
import SystemCopy from './SystemCopy';
import Watch from './Watch';
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { listCards, getFile, importFiles, downloadFile, type FileInfo } from '../../lib/storage';
import { fileRoute } from '../../lib/fileRoute';
import FolderChanges from './FolderChanges';
import { type Folder, folderFiles } from './folderFiles';
const picker = (
  window as Window & { showDirectoryPicker?: (options: { mode: 'readwrite' }) => Promise<Folder> }
).showDirectoryPicker;
import { supported } from './intake';
import BatchIntake from './BatchIntake';
export default function Sync() {
  const { state } = useLocation() as { state: { copy?: string } | null };
  const [list, files] = useState<FileInfo[]>([]),
    [selected, select] = useState(state?.copy ?? ''),
    [dir, connect] = useState<Folder>(),
    [remote, show] = useState<File[]>([]);
  const [message, say] = useState(''),
    [busy, working] = useState(false),
    [route, link] = useState(''),
    [choice, pick] = useState('');
  useEffect(() => {
    void listCards()
      .then(files)
      .catch(() => say('File list unavailable.'));
  }, []);
  async function run(task: () => Promise<string>) {
    working(true);
    link('');
    say('');
    try {
      say(await task());
    } catch (e) {
      say(e instanceof Error ? e.message : 'Folder unavailable. Try another folder.');
    } finally {
      working(false);
    }
  }
  const updateFolder = useCallback((items: File[]) => {
    show(items);
    pick('');
  }, []);
  async function refresh(folder: Folder) {
    const items = await folderFiles(folder);
    updateFolder(items);
    return items.length + ' files in ' + folder.name;
  }
  const save = useCallback((name: string, blob: Blob) => snapshot(dir!, name, blob), [dir]);
  async function push() {
    const f = await getFile(selected);
    if (!f) throw Error('Choose a file in your workspace.');
    if (f.type === projectType) {
      const { exportLibrary } = await import('../../lib/backup');
      const blob = await exportLibrary(false, [f.id]);
      if (dir) return snapshot(dir, 'Scan.odbackup', blob);
      downloadFile({ ...f, blob, size: blob.size, type: blob.type, name: 'Scan.odbackup' });
      return 'Portable OCR backup requested. Restore in Recovery.';
    }
    if (!dir) {
      downloadFile(f);
      return 'Download requested.';
    }
    const result = await snapshot(dir, f.name, f.blob);
    await refresh(dir);
    return result;
  }
  async function pull(file: File) {
    const name = file.name.replace(/^[a-f0-9]{64}--/, '');
    if (!supported.test(name))
      throw Error('Choose an Office file, OpenDesk project, PDF, image or text file.');
    const hash = await digest(file);
    if (/^[a-f0-9]{64}--/.test(file.name) && !file.name.startsWith(hash + '--'))
      throw Error('Snapshot changed since backup. Verify the source before importing.');
    for (const meta of await listCards()) {
      if (meta.name !== name || meta.size !== file.size) continue;
      const f = await getFile(meta.id);
      if (f && (await digest(f.blob)) === hash) {
        link(fileRoute(f));
        return 'Already in sync. The same content is stored locally.';
      }
    }
    const [copy] = await importFiles([new File([file], name, { type: file.type })]);
    files(await listCards());
    link(fileRoute(copy));
    select(copy.id);
    return 'Imported ' + name + ' as a separate copy.';
  }
  const [connection, nextConnection] = useState(0),
    chosen = remote.find((f) => f.name === choice);
  return (
    <>
      <p>
        Choose a dedicated folder on this device, including one mirrored by a cloud app. Automatic
        backup is optional. Your provider may upload the copies to people with access to that
        folder. OpenDesk keeps older versions. Maximum 60 MB per file.
      </p>
      {picker ? (
        <div className="actions">
          <button
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const folder = await picker.call(window, { mode: 'readwrite' });
                const status = await refresh(folder);
                nextConnection((n) => n + 1);
                connect(folder);
                return status;
              })
            }
          >
            {dir ? 'Change folder' : 'Choose folder'}
          </button>
          {dir && (
            <>
              <strong>{dir.name}</strong>
              <button disabled={busy} onClick={() => void run(() => refresh(dir))}>
                Refresh folder
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  nextConnection((n) => n + 1);
                  connect(undefined);
                  show([]);
                  pick('');
                  say('Folder disconnected.');
                }}
              >
                Disconnect
              </button>
            </>
          )}
        </div>
      ) : (
        <p>
          This browser supports manual imports and downloads. Save the download to your synced
          folder.
        </p>
      )}
      {dir && (
        <FolderChanges
          key={connection}
          folder={dir}
          files={remote}
          load={updateFolder}
          busy={busy}
        />
      )}
      <BatchIntake key={connection} remote={remote} refresh={files} />
      <div className="pair">
        <div>
          <h3>From OpenDesk</h3>
          <select
            aria-label="Local file"
            value={selected}
            onChange={(e) => select(e.target.value)}
            disabled={busy}
          >
            <option value="">Choose local file</option>
            {list
              .filter((f) => (supported.test(f.name) || f.type === projectType) && f.size <= limit)
              .map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} · {new Date(f.updatedAt).toLocaleString()}
                </option>
              ))}
          </select>
          <div className="actions">
            <button className="main" disabled={!selected || busy} onClick={() => void run(push)}>
              {dir ? 'Sync a copy' : 'Download copy'}
            </button>
          </div>
          {selected && list.find((f) => f.id === selected)?.type === projectType && (
            <p>OCR backups include original source images. Restore through Recovery.</p>
          )}
          {selected && list.find((f) => f.id === selected)?.type !== projectType && (
            <SystemCopy key={selected} id={selected} />
          )}
        </div>
        <div>
          <h3>To OpenDesk</h3>
          {dir ? (
            <>
              <select
                aria-label="Folder file"
                value={choice}
                onChange={(e) => pick(e.target.value)}
                disabled={busy}
              >
                <option value="">Choose folder file</option>
                {remote.map((f) => (
                  <option key={f.name} value={f.name}>
                    {f.name.replace(/^[a-f0-9]{64}--/, '')} ·{' '}
                    {new Date(f.lastModified).toLocaleString()}
                  </option>
                ))}
              </select>
              <div className="actions">
                <button
                  disabled={!chosen || busy}
                  onClick={() => chosen && void run(() => pull(chosen))}
                >
                  Import a copy
                </button>
              </div>
            </>
          ) : (
            <label>
              Import from device
              <input
                disabled={busy}
                type="file"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void run(() => pull(f));
                  e.target.value = '';
                }}
              />
            </label>
          )}
        </div>
      </div>
      {dir && selected && (
        <Watch
          key={selected + ':' + connection}
          id={selected}
          list={list.filter(
            (f) =>
              (supported.test(f.name) || f.type === projectType) &&
              f.id !== selected &&
              f.size <= limit,
          )}
          save={save}
        />
      )}
      <p role="status">{busy ? 'Checking files…' : message}</p>
      {route && <Link to={route}>Open local file</Link>}
    </>
  );
}
