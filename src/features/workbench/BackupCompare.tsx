import VersionText from './VersionText';
import { useEffect, useState, useRef } from 'react';
import { useWords } from '../../lib/locale';
import type { StoredFile } from '../../lib/storage';
import { compareArchive, restoreMissing, restorable, type Comparison } from './backupCompare';
export default function BackupCompare({ files }: { files: StoredFile[] }) {
  const t = useWords(),
    [rows, setRows] = useState<Comparison[]>([]),
    [selected, select] = useState(new Set<string>()),
    [message, say] = useState(''),
    [filter, search] = useState(''),
    [checking, setChecking] = useState(false),
    [busy, setBusy] = useState(false),
    [count, show] = useState(30);
  const controller = useRef<AbortController>();
  useEffect(() => () => controller.current?.abort(), []);
  async function compare() {
    const c = new AbortController();
    controller.current = c;
    setChecking(true);
    setBusy(true);
    setRows([]);
    select(new Set());
    say('Checking files…');
    try {
      const results = await compareArchive(files, c.signal, (n) => say('Checked ' + n + ' files'));
      setRows(results);
      say(
        results.filter((r) => r.status === 'Missing').length +
          ' missing out of ' +
          results.length +
          ' files',
      );
    } catch {
      say(
        c.signal.aborted
          ? 'Comparison stopped.'
          : 'Could not read local files. Check storage and try again.',
      );
    } finally {
      setBusy(false);
      controller.current = undefined;
      setChecking(false);
    }
  }
  async function restore() {
    setBusy(true);
    try {
      const n = await restoreMissing(rows, selected);
      say(
        'Restored ' +
          n +
          ' files. Skipped ' +
          (selected.size - n) +
          ' already present or in trash. Compare again to refresh.',
      );
      setRows([]);
      select(new Set());
    } catch {
      say('Restore failed. Check storage space and try again.');
    } finally {
      setBusy(false);
    }
  }
  const results = rows.filter((r) =>
    [r.file.name, r.localName, r.status].some((v) =>
      v?.toLowerCase().includes(filter.trim().toLowerCase()),
    ),
  );
  return (
    <details>
      <summary>{t('Compare with this device')}</summary>
      <p>
        Checks file contents by original ID, excluding metadata and linked OCR images. Use the
        separate copy option for OCR projects or changed versions.
      </p>
      {checking ? (
        <button type="button" onClick={() => controller.current?.abort()}>
          Stop comparison
        </button>
      ) : (
        <button type="button" disabled={busy} onClick={() => void compare()}>
          Compare backup files
        </button>
      )}
      <p role="status">{message}</p>
      {!!rows.length && (
        <fieldset disabled={busy}>
          <legend>Restore missing files with their original IDs</legend>
          <p>
            Existing and trashed files are skipped. Settings and collections stay unchanged. Include
            linked files when needed.
          </p>
          <label>
            Search name or status
            <input
              type="search"
              value={filter}
              onChange={(e) => {
                search(e.target.value);
                show(30);
              }}
            />
          </label>
          <button
            type="button"
            onClick={() =>
              select(
                new Set([
                  ...selected,
                  ...results
                    .filter((r) => r.status === 'Missing' && restorable(r.file))
                    .map((r) => r.file.id),
                ]),
              )
            }
          >
            Select all missing matches
          </button>
          <button type="button" onClick={() => select(new Set())}>
            Clear selection
          </button>
          <ul style={{ maxHeight: 260, overflow: 'auto', overflowWrap: 'anywhere' }}>
            {results.slice(0, count).map(({ file, status, localName }) => (
              <li key={file.id}>
                <label>
                  {status === 'Missing' && restorable(file) && (
                    <input
                      type="checkbox"
                      checked={selected.has(file.id)}
                      onChange={(e) => {
                        const next = new Set(selected);
                        if (e.target.checked) next.add(file.id);
                        else next.delete(file.id);
                        select(next);
                      }}
                    />
                  )}
                  {file.name} · {status} {localName && localName !== file.name && ' · ' + localName}
                </label>
                {status === 'Different content' && (
                  <VersionText
                    id={file.id}
                    input={{
                      name: file.name,
                      size: file.size,
                      arrayBuffer: () => file.blob.arrayBuffer(),
                    }}
                  />
                )}
              </li>
            ))}
          </ul>
          {results.length > count && (
            <button type="button" onClick={() => show(count + 30)}>
              Show more matches
            </button>
          )}
          <button type="button" disabled={!selected.size} onClick={() => void restore()}>
            Restore {selected.size} selected files including hidden selections
          </button>
        </fieldset>
      )}
    </details>
  );
}
