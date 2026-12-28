import SystemCopy from './SystemCopy';
import Watch from './Watch';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listCards, getFile, importFiles, downloadFile, type FileInfo } from '../../lib/storage';
import { fileRoute } from '../../lib/fileRoute';
type Folder = FileSystemDirectoryHandle & {
  values: () => AsyncIterableIterator<FileSystemFileHandle | FileSystemDirectoryHandle>;
};
const picker = (
  window as Window & { showDirectoryPicker?: (options: { mode: 'readwrite' }) => Promise<Folder> }
).showDirectoryPicker;
const supported =
  /\.(docx|pptx|xlsx|opensheet|openslides|opendoc|pdf|txt|md|csv|tsv|ods|odp|xls|ppt|png|jpe?g|webp)$/i;
const limit = 60000000;
async function digest(blob: Blob) {
  if (blob.size > limit) throw Error('Choose a file under 60 MB.');
  const bytes = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(bytes)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
async function snapshot(dir: Folder, name: string, blob: Blob) {
  const hash = await digest(blob);
  const filename = hash + '--' + name.replace(/[\\/:*?"<>|]/g, '_').slice(-80);
  let existing: FileSystemFileHandle | undefined;
  try {
    existing = await dir.getFileHandle(filename);
  } catch (e) {
    if (!(e instanceof DOMException && e.name === 'NotFoundError')) throw e;
  }
  if (existing) {
    if ((await digest(await existing.getFile())) === hash)
      return 'Already in sync. The folder has this exact version.';
    throw Error('The matching snapshot was modified. Choose another folder to keep both versions.');
  }
  const handle = await dir.getFileHandle(filename, { create: true });
  if ((await handle.getFile()).size) throw Error('Another file appeared. Refresh the folder.');
  const writer = await handle.createWritable();
  try {
    await writer.write(blob);
    await writer.close();
  } catch (e) {
    await writer.abort().catch(() => {});
    throw e;
  }
  if (hash !== (await digest(await handle.getFile())))
    throw Error('Unable to verify the saved file.');
  return 'Saved and verified ' + name + '. Earlier versions stay in the folder.';
}
export default function Sync() {
  const [list, files] = useState<FileInfo[]>([]),
    [selected, select] = useState(''),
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
  async function refresh(folder: Folder) {
    const items: File[] = [];
    for await (const item of folder.values()) {
      if (item.kind === 'file' && supported.test(item.name)) items.push(await item.getFile());
      if (items.length >= 500)
        throw Error('Choose a folder containing fewer than 500 supported files.');
    }
    show(items.sort((a, b) => b.lastModified - a.lastModified));
    pick('');
    return items.length + ' files in ' + folder.name;
  }
  const save = useCallback((name: string, blob: Blob) => snapshot(dir!, name, blob), [dir]);
  async function push() {
    const f = await getFile(selected);
    if (!f) throw Error('Choose a file in your workspace.');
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
  const [connection, nextConnection] = useState(0);
  const chosen = remote.find((f) => f.name === choice);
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
              .filter((f) => supported.test(f.name) && f.size <= limit)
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
          {selected && <SystemCopy key={selected} id={selected} />}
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
      {dir && selected && <Watch key={selected + ':' + connection} id={selected} save={save} />}
      <p role="status">{busy ? 'Checking files…' : message}</p>
      {route && <Link to={route}>Open local file</Link>}
    </>
  );
}
