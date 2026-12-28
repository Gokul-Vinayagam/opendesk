import PageText from './PageText';
import { useState } from 'react';
import { ImageInput } from './Signature';
import type { Studio } from './useStudio';
export default function Replace({ s, page }: { s: Studio; page: number }) {
  const [ordinal, choose] = useState('');
  const [all, setAll] = useState(false),
    [partial, setPartial] = useState(false);
  const [find, match] = useState(''),
    [text, replace] = useState('');
  return (
    <>
      <PageText
        s={s}
        page={page}
        pick={(v) => {
          match(v);
          replace(v);
        }}
      />
      <p>
        Edits the selected page in a separate copy. Each edited Latin text run must use a standard
        WinAnsi font and fit its original width. Simple split runs with zero positioning offsets are
        supported. By default, the entire run must match exactly once. Image replacement supports a
        direct image and fits its existing frame. Choose a draw number to edit just one use of a
        repeated image. Old objects can remain in the file. Use Redact for sensitive content.
      </p>
      <label>
        Exact text run
        <input value={find} onChange={(e) => match(e.target.value)} />
      </label>
      <label>
        New text
        <input value={text} onChange={(e) => replace(e.target.value)} />
      </label>
      <label>
        <input type="checkbox" checked={partial} onChange={(e) => setPartial(e.target.checked)} />{' '}
        Match within longer text runs
      </label>
      <label>
        <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Replace
        all supported matches on this page
      </label>
      <button
        disabled={!find || !text}
        onClick={() =>
          s.copy('replace', undefined, { kind: 'text', page, find, text, all, partial })
        }
      >
        Save text replacement
      </button>
      <label>
        Image object number in page drawing order (optional)
        <input
          type="number"
          min="1"
          step="1"
          value={ordinal}
          onChange={(e) => choose(e.target.value)}
        />
      </label>
      <p>
        Leave blank for a single image. Count direct object draws from 1, including forms. Review
        the saved copy.
      </p>
      <ImageInput
        label={ordinal ? 'Replace chosen image in copy' : 'Replace single image in copy'}
        onImage={(image) =>
          s.copy('replace', undefined, {
            kind: 'image',
            page,
            image,
            ordinal: ordinal ? Number(ordinal) : undefined,
          })
        }
        report={s.report}
      />
    </>
  );
}
