import PageText from './PageText';
import { useState } from 'react';
import { ImageInput } from './Signature';
import type { Studio } from './useStudio';
export default function Replace({ s, page }: { s: Studio; page: number }) {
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
        Edits the selected page in a separate copy. Only a unique, full ASCII text run with a
        standard WinAnsi font and a replacement no wider than the original is supported. Image
        replacement requires a single direct image and fits its existing frame. Old objects can
        remain in the file. Use Redact for sensitive content.
      </p>
      <label>
        Exact text run
        <input value={find} onChange={(e) => match(e.target.value)} />
      </label>
      <label>
        New text
        <input value={text} onChange={(e) => replace(e.target.value)} />
      </label>
      <button
        disabled={!find || !text}
        onClick={() => s.copy('replace', undefined, { kind: 'text', page, find, text })}
      >
        Save text replacement
      </button>
      <ImageInput
        label="Replace single image in copy"
        onImage={(image) => s.copy('replace', undefined, { kind: 'image', page, image })}
        report={s.report}
      />
    </>
  );
}
