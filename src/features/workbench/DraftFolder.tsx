import { useEffect, useRef, useState } from 'react';
import { combine, type Edit } from './draft';
type Folder = FileSystemDirectoryHandle & {
  values: () => AsyncIterableIterator<FileSystemFileHandle | FileSystemDirectoryHandle>;
};
const picker = (
  window as Window & { showDirectoryPicker?: (opts: { mode: 'readwrite' }) => Promise<Folder> }
).showDirectoryPicker;
export default function DraftFolder({
  data,
  receive,
}: {
  data: Edit[];
  receive: (e: Edit[]) => void;
}) {
  const [dir, set] = useState<Folder>(),
    [msg, say] = useState('');
  const latest = useRef({ data, receive });
  useEffect(() => {
    latest.current = { data, receive };
  }, [data, receive]);
  useEffect(() => {
    if (!dir) return;
    const folder = dir;
    const mine = 'opendesk-draft-' + crypto.randomUUID() + '.json';
    let stop = false,
      timer = 0,
      previous = '',
      own: FileSystemFileHandle | undefined;
    const seen = new Map<string, string>();
    async function tick() {
      try {
        let n = 0,
          total = 0;
        for await (const h of folder.values()) {
          if (stop) return;
          if (
            h.kind !== 'file' ||
            h.name === mine ||
            !/^opendesk-draft-[a-f0-9-]{36}\.json$/.test(h.name)
          )
            continue;
          if (++n > 64) throw Error('Use a dedicated folder with at most 64 draft histories.');
          const file = await h.getFile();
          total += file.size;
          if (file.size > 3000000 || total > 16000000)
            throw Error('Folder history is too large. Start a fresh draft.');
          const key = file.lastModified + '-' + file.size;
          if (seen.get(h.name) === key || !file.size) continue;
          const incoming = combine(JSON.parse(await file.text()) as Edit[]).edits;
          if (stop) return;
          latest.current.receive(incoming);
          seen.set(h.name, key);
        }
        const raw = JSON.stringify(latest.current.data);
        if (!stop && raw !== previous && raw !== '[]') {
          own ??= await folder.getFileHandle(mine, { create: true });
          if (stop) return;
          if ((await (await own.getFile()).text()) !== previous)
            throw Error('Snapshot changed externally. Reconnect to keep both histories.');
          const writer = await own.createWritable();
          try {
            await writer.write(raw);
            await writer.close();
          } catch (e) {
            await writer.abort().catch(() => {});
            throw e;
          }
          if ((await (await own.getFile()).text()) !== raw)
            throw Error('Cannot verify the folder copy.');
          previous = raw;
        }
        if (!stop) {
          say('Connected to ' + folder.name + ' · checked ' + new Date().toLocaleTimeString());
          timer = window.setTimeout(() => void tick(), 10000);
        }
      } catch (e) {
        if (!stop) {
          set(undefined);
          say(e instanceof Error ? e.message : 'Folder unavailable.');
        }
      }
    }
    void tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [dir]);
  if (!picker) return null;
  return (
    <details>
      <summary>Two-way folder sync</summary>
      <p>
        Choose one dedicated folder per draft. Matching OpenDesk draft histories in it merge into
        this room every 10 seconds while open. Everyone with access may read deleted text. A cloud
        folder can upload the history. Disconnecting leaves saved copies.
      </p>
      {dir ? (
        <button
          onClick={() => {
            set(undefined);
            say('Disconnected');
          }}
        >
          Stop folder sync
        </button>
      ) : (
        <button
          onClick={() =>
            void picker
              .call(window, { mode: 'readwrite' })
              .then(set)
              .catch(() => say('No folder connected.'))
          }
        >
          Choose shared draft folder
        </button>
      )}
      <p role="status">{msg}</p>
    </details>
  );
}
