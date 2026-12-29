import { useState } from 'react';
import { listCards, type FileInfo } from '../../lib/storage';
import { fileSize } from '../../lib/fileFormat';
import { useWords } from '../../lib/locale';
export default function BackupFiles({
  selection,
  choose,
  busy,
}: {
  selection?: string[];
  choose: (s?: string[]) => void;
  busy: boolean;
}) {
  const t = useWords(),
    [cards, list] = useState<FileInfo[]>([]),
    [query, find] = useState(''),
    [msg, say] = useState('');
  const keys = new Set(selection);
  const matches = cards.filter((f) => f.name.toLowerCase().includes(query.trim().toLowerCase()));
  const selected = cards.filter((f) => keys.has(f.id));
  async function load() {
    try {
      list(await listCards());
      say('');
    } catch {
      say('File list unavailable.');
    }
  }
  return (
    <fieldset disabled={busy}>
      <label>
        <input
          type="checkbox"
          checked={!!selection}
          onChange={(e) => {
            choose(e.target.checked ? [] : undefined);
            if (e.target.checked) void load();
          }}
        />
        {t('Choose files for backup')}
      </label>
      {selection && (
        <>
          <p>
            Select any attachments you want to transfer separately. Linked OCR images are included
            automatically. Collection names are kept only for selected files.
          </p>
          <label>
            {t('Search files for backup')}
            <input type="search" value={query} onChange={(e) => find(e.target.value)} />
          </label>
          <div className="actions">
            <button
              onClick={() => choose([...new Set([...selection, ...matches.map((f) => f.id)])])}
            >
              {t('Select matches')}
            </button>
            <button onClick={() => choose([])}>{t('Clear selection')}</button>
            <button onClick={() => void load()}>Refresh list</button>
          </div>
          <div style={{ maxHeight: 250, overflow: 'auto' }}>
            {matches.map((f) => (
              <label
                key={f.id}
                style={{ display: 'block', contentVisibility: 'auto', minHeight: 36 }}
              >
                <input
                  type="checkbox"
                  checked={keys.has(f.id)}
                  onChange={(e) =>
                    choose(
                      e.target.checked
                        ? [...selection, f.id]
                        : selection.filter((id) => id !== f.id),
                    )
                  }
                />
                {f.name} · {fileSize(f.size)}
              </label>
            ))}
          </div>
          <p role="status">
            {selection.length} selected · {fileSize(selected.reduce((n, f) => n + f.size, 0))}{' '}
            before OCR images. {msg}
          </p>
        </>
      )}
    </fieldset>
  );
}
