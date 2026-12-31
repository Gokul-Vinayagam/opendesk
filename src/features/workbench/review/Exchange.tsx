import { useCallback, useEffect, useState, useRef } from 'react';
import { createTextFile, downloadFile } from '../../../lib/storage';
import { useWords } from '../../../lib/locale';
import { choices } from './proposals';
export default function Exchange({
  match,
  size,
  chosen,
  pick,
}: {
  match: string;
  size: number;
  chosen: Set<number>;
  pick: (items: Set<number>) => void;
}) {
  const [pending, show] = useState<number[]>([]),
    [message, say] = useState('');
  const t = useWords();
  const channel = useRef<BroadcastChannel>();
  const receive = useCallback(
    (raw: string) => {
      try {
        show(choices(raw, match, size));
        say('Review the incoming selection before adding it.');
      } catch (e) {
        show([]);
        say(e instanceof Error ? e.message : 'Cannot read choices.');
      }
    },
    [match, size],
  );
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const room = new BroadcastChannel('review-' + match);
    channel.current = room;
    room.onmessage = (e) => {
      if (typeof e.data === 'string') receive(e.data);
    };
    return () => room.close();
  }, [match, receive]);
  function send(download: boolean) {
    const raw = JSON.stringify({ version: 1, match, items: [...chosen].sort((a, b) => a - b) });
    if (download) {
      const file = createTextFile('Review.choices.json'),
        blob = new Blob([raw], { type: 'application/json' });
      downloadFile({ ...file, blob, type: blob.type, size: blob.size });
    } else {
      channel.current?.postMessage(raw);
      say('Sent to open reviews of this pair in this browser.');
    }
  }
  return (
    <details>
      <summary>{t('Exchange review choices')}</summary>
      <p>
        Open the same two saved versions in the same order. Share only the file fingerprints and
        selected item numbers. Document contents are excluded. Accept files only from people you
        trust.
      </p>
      <div className="actions">
        <button type="button" disabled={!chosen.size} onClick={() => send(true)}>
          {t('Download choices')}
        </button>
        {typeof BroadcastChannel !== 'undefined' && (
          <button type="button" disabled={!chosen.size} onClick={() => send(false)}>
            {t('Suggest in other tabs')}
          </button>
        )}
        <label>
          {t('Load choices')}
          <input
            type="file"
            accept=".json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              show([]);
              if (!f) return;
              if (f.size > 40000) {
                say('Use a review file under 40 KB.');
                return;
              }
              void f
                .text()
                .then(receive)
                .catch(() => say('Cannot read this file.'));
            }}
          />
        </label>
      </div>
      <p role="status">{message}</p>
      {pending.length > 0 && (
        <>
          <p>Items in the unfiltered list · {pending.map((i) => i + 1).join(', ')}</p>
          <button
            type="button"
            onClick={() => {
              pick(new Set([...chosen, ...pending]));
              show([]);
              say('Choices added. Check your selection before saving.');
            }}
          >
            {t('Add suggested choices')}
          </button>
          <button
            type="button"
            onClick={() => {
              show([]);
              say('');
            }}
          >
            {t('Cancel')}
          </button>
        </>
      )}
    </details>
  );
}
