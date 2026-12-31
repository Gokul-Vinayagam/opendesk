import { readSource, type Passage } from './rich/content';
import Preview from './rich/Preview';
import { useWords } from '../../lib/locale';
import { useState, useEffect } from 'react';
import { listCards, type FileInfo } from '../../lib/storage';
import { readable, extract } from './source';
export default function DraftSource({
  append,
  formatted,
}: {
  append: (value: string) => void;
  formatted: (value: Passage) => void;
}) {
  const t = useWords();
  const [rich, enable] = useState(false),
    [document, show] = useState<Passage>();

  const [files, set] = useState<FileInfo[]>([]),
    [id, select] = useState(''),
    [text, preview] = useState(''),
    [error, say] = useState('');
  const supported = /\.(docx|opendoc|rtf|odt)$/i.test(files.find((f) => f.id === id)?.name ?? '');
  useEffect(() => {
    void listCards()
      .then((rows) => set(rows.filter(readable)))
      .catch(() => say('Cannot read library.'));
  }, []);
  useEffect(() => {
    const c = new AbortController();
    if (id && rich) {
      void readSource(id, c.signal)
        .then((v) => {
          if (!c.signal.aborted) show(v);
        })
        .catch((e) => {
          if (!c.signal.aborted)
            say(e instanceof Error ? e.message : 'Could not read this source.');
        });
    } else if (id)
      void extract(id, c.signal)
        .then((s) => {
          if (!c.signal.aborted) preview(s);
        })
        .catch((e) => {
          if (!c.signal.aborted) say(e.message);
        });
    return () => c.abort();
  }, [id, rich]);
  return (
    <details>
      <summary>Bring a document into this draft</summary>
      <p>
        Preview and edit the extracted text before sharing. Everyone connected can see additions in
        the permanent history.
      </p>
      <select
        aria-label="Draft source"
        value={id}
        onChange={(e) => {
          preview('');
          say('');
          enable(false);
          show(undefined);
          select(e.target.value);
        }}
      >
        <option value="">Select a local file</option>
        {files.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </select>
      {supported && (
        <label>
          <input
            type="checkbox"
            checked={rich}
            onChange={(e) => {
              enable(e.target.checked);
              show(undefined);
              preview('');
              say('');
            }}
          />
          {t('Preview with formatting')}
        </label>
      )}
      {rich && document && (
        <>
          <p>
            Only the previewed text and supported styles will be shared. Tables become tab-separated
            lines. Page layout, images and comments are omitted.
          </p>
          <Preview source={document} label={t('Preview with formatting')} />
          <button
            type="button"
            disabled={!document.text.trim()}
            onClick={() => {
              try {
                formatted(document);
                show(undefined);
                enable(false);
                select('');
                say('');
              } catch (e) {
                say(e instanceof Error ? e.message : 'Cannot append this document.');
              }
            }}
          >
            {t('Append formatted text')}
          </button>
        </>
      )}
      {id && !rich && (
        <>
          <textarea
            aria-label="Preview before sharing"
            rows={5}
            value={text}
            onChange={(e) => preview(e.target.value)}
          />
          <button
            disabled={!text.trim()}
            onClick={() => {
              try {
                append(text);
                select('');
                preview('');
                say('');
              } catch (e) {
                say(e instanceof Error ? e.message : 'Unable to append.');
              }
            }}
          >
            Append and share text
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
