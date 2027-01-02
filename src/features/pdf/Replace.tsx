import { useWords } from '../../lib/locale';
import ImagePlacement from './ImagePlacement';
import { range } from './desk/types';
import { studioTask } from './studioClient';
import PageText from './PageText';
import { useState } from 'react';
import { ImageInput } from './Signature';
import type { Studio } from './useStudio';
export default function Replace({ s, page }: { s: Studio; page: number }) {
  const t = useWords();
  const [number, pickNumber] = useState('');
  const [allUses, together] = useState(false),
    [ordinal, choose] = useState('');
  const [all, setAll] = useState(false),
    [partial, setPartial] = useState(false);
  const [fit, scale] = useState(false);
  const occurrence = all || !number ? undefined : Number(number);
  const [find, match] = useState(''),
    [text, replace] = useState('');
  const [scope, setScope] = useState('current'),
    [input, setInput] = useState('');
  const [preview, show] = useState<{ key: string; report: string }>();
  const size = s.pdf?.numPages ?? 0;
  const key = JSON.stringify([scope, input, find, text, partial, fit, all, page, occurrence]);
  function submit(review: boolean) {
    let pages: number[];
    try {
      if (scope === 'all' && size > 200) throw Error('Choose up to 200 pages at once.');
      pages =
        scope === 'current'
          ? [page]
          : scope === 'all'
            ? Array.from({ length: size }, (_, i) => i)
            : range(input, size);
      if (pages.length > 200) throw Error('Choose up to 200 pages at once.');
    } catch (e) {
      s.report(e instanceof Error ? e.message : 'Choose valid pages.');
      return;
    }
    const change = {
      kind: 'text' as const,
      page,
      find,
      text,
      all,
      partial,
      fit,
      pages,
      occurrence,
    };
    if (!review) {
      s.copy('replace', undefined, change);
      return;
    }
    show(undefined);
    void s.run(async (signal) => {
      const result = await studioTask(
        { kind: 'reviewReplacement', change, input: await s.blob.arrayBuffer() },
        signal,
      );
      if ('report' in result) show({ key, report: result.report });
    });
  }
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
        Edits are saved in a separate copy. Each edited text run must fit its original width.
        Supports WinAnsi and simple ASCII in standard Helvetica, Times and Courier fonts, including
        basic marked spans and quoted line breaks. Supported embedded WinAnsi and Identity-H
        TrueType fonts can reuse characters from the same run. Identity-H needs a simple Unicode map
        and unambiguous glyphs. Custom spacing can follow matching word boundaries. For adjustments
        inside a word, keep the same character count. By default, the entire run must match exactly
        once. Image replacement supports a direct image and fits its existing frame. Choose a draw
        number to edit just one use of a repeated image. Old objects can remain in the file. Use
        Redact for sensitive content.
      </p>
      {size > 1 && (
        <label>
          Text replacement pages
          <select value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="current">Current page ({page + 1})</option>
            <option value="range">Page range</option>
            {size <= 200 && <option value="all">All {size} pages</option>}
          </select>
        </label>
      )}
      {scope === 'range' && (
        <label>
          Pages to edit (up to 200)
          <input
            maxLength={800}
            placeholder="1-3,5"
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
        </label>
      )}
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
        all supported matches {scope === 'current' ? 'on this page' : 'on selected pages'}
      </label>
      {!all && (
        <label>
          {t('Match number')}
          <input
            type="number"
            min="1"
            step="1"
            value={number}
            placeholder="Unique match"
            onChange={(e) => pickNumber(e.target.value)}
          />
        </label>
      )}
      {!all && (
        <p>
          Leave blank for a unique match. For repeated text, count from 1 in PDF drawing order
          across the selected pages. Use Check replacements to confirm the page and surrounding
          text.
        </p>
      )}
      <label>
        <input type="checkbox" checked={fit} onChange={(e) => scale(e.target.checked)} />
        Fit longer runs by reducing horizontal scale to at least 75% (simple spacing only)
      </label>
      <button disabled={!find || !text || find === text} onClick={() => submit(true)}>
        Check replacements
      </button>
      {preview?.key === key && <p role="status">{preview.report}</p>}
      <button disabled={!find || !text || find === text} onClick={() => submit(false)}>
        Save text replacement
      </button>
      <label>
        Image object number in page drawing order (optional) · Page {page + 1}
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
      <label>
        <input type="checkbox" checked={allUses} onChange={(e) => together(e.target.checked)} />
        Replace every use of the selected image resource on this page
      </label>
      <ImagePlacement s={s} page={page} ordinal={Number(ordinal || 1)} />
      <ImageInput
        label={
          allUses
            ? 'Replace repeated image in copy'
            : ordinal
              ? 'Replace chosen image in copy'
              : 'Replace single image in copy'
        }
        onImage={(image) =>
          s.copy('replace', undefined, {
            kind: 'image',
            page,
            image,
            allUses,
            ordinal: ordinal ? Number(ordinal) : undefined,
          })
        }
        report={s.report}
      />
    </>
  );
}
