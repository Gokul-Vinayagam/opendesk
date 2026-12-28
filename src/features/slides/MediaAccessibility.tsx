import { useState } from 'react';
import { parseVtt } from './captions';
import type { Item } from './model';
export default function MediaAccessibility({
  object: o,
  update,
}: {
  object: Item;
  update: (p: Partial<Item>) => void;
}) {
  const [error, setError] = useState('');
  return (
    <fieldset>
      <legend>Media accessibility</legend>
      <label>
        Media transcript
        <textarea
          maxLength={20000}
          value={o.transcript ?? ''}
          onChange={(e) => update({ transcript: e.target.value })}
        />
      </label>
      {o.kind === 'video' && (
        <>
          <label>
            Caption language
            <select
              aria-label="Caption language"
              value={o.captionLanguage ?? 'en'}
              onChange={(e) => update({ captionLanguage: e.target.value })}
            >
              {[
                ['en', 'English'],
                ['ta', 'Tamil'],
                ['hi', 'Hindi'],
                ['fr', 'French'],
                ['de', 'German'],
                ['es', 'Spanish'],
                ['ar', 'Arabic'],
                ['ja', 'Japanese'],
                ['zh', 'Chinese'],
              ].map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Import WebVTT captions
            <input
              type="file"
              accept=".vtt,text/vtt"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                setError('');
                if (f.size > 200000) {
                  setError('Caption file exceeds 200 KB.');
                  return;
                }
                void f
                  .text()
                  .then((text) =>
                    update({
                      captions: parseVtt(text),
                      captionLanguage: o.captionLanguage ?? 'en',
                    }),
                  )
                  .catch((e) =>
                    setError(e instanceof Error ? e.message : 'Could not read captions.'),
                  );
              }}
            />
          </label>
          <p>
            {o.captions?.length ?? 0} caption cues. Plain-text WebVTT only; captions stay in native
            projects.
          </p>
          {!!o.captions?.length && (
            <button onClick={() => update({ captions: undefined })}>Remove captions</button>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </fieldset>
  );
}
