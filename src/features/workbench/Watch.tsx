import { useEffect, useState } from 'react';
import { getFile, listCards } from '../../lib/storage';
export default function Watch({
  id,
  save,
}: {
  id: string;
  save: (name: string, data: Blob) => Promise<string>;
}) {
  const [auto, start] = useState(false),
    [status, say] = useState('');
  useEffect(() => {
    if (!auto) return;
    let stopped = false,
      last = '',
      timer = 0;
    async function tick() {
      try {
        const card = (await listCards()).find((f) => f.id === id);
        if (stopped) return;
        if (!card) throw Error('Source removed.');
        const marker = JSON.stringify([card.updatedAt, card.name, card.size]);
        if (last !== marker) {
          const f = await getFile(id);
          if (stopped) return;
          if (!f) throw Error('Source removed.');
          say('Saving a verified copy…');
          const result = await save(f.name, f.blob);
          if (stopped) return;
          say(result);
          last = marker;
        }
        timer = window.setTimeout(() => void tick(), 15000);
      } catch (e) {
        if (!stopped) {
          start(false);
          say('Stopped. ' + (e instanceof Error ? e.message : 'Check folder permission.'));
        }
      }
    }
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [auto, id, save]);
  return (
    <>
      <label>
        <input
          type="checkbox"
          checked={auto}
          onChange={(e) => {
            start(e.target.checked);
            say('');
          }}
        />{' '}
        Automatically back up this file every 15 seconds while this panel stays open
      </label>
      <p>
        Only changed versions are copied. A cloud-linked folder may upload them. Switching file or
        folder stops the watch. A write already started will finish.
      </p>
      <p role="status">{status}</p>
    </>
  );
}
