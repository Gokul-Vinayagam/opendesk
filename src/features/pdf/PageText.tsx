import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Studio } from './useStudio';

export default function PageText({
  s,
  page,
  pick,
}: {
  s: Studio;
  page: number;
  pick: (text: string) => void;
}) {
  const [lines, setLines] = useState<string[]>();
  const [error, report] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const pdf = s.pdf;
  useEffect(() => {
    let active = true;
    if (!pdf || s.locked) return;

    void pdf
      .getPage(page + 1)
      .then((p) => p.getTextContent({ disableNormalization: true }))
      .then(({ items }) => {
        if (!active) return;
        const text = items.flatMap((i) => ('str' in i && i.str.trim() ? [i.str] : []));
        if (text.length > 10000 || text.join('').length > 250000) throw new Error();
        setLines(text);
      })
      .catch(() => {
        if (active) report('Text picker unavailable on this page. Enter the exact run below.');
      });
    return () => {
      active = false;
    };
  }, [pdf, page, s.locked]);
  async function toWriter() {
    if (!lines?.length) return;
    setBusy(true);
    try {
      const { newWriter, paragraph } = await import('../writer/model');
      const doc = await newWriter(s.fileName.replace(/\.pdf$/i, '') + ' · Page ' + (page + 1), {
        type: 'doc',
        content: lines.map(paragraph),
      });
      navigate('/writer/?id=' + doc.id);
    } catch {
      report('Could not make a Writer copy. Check available space and page size.');
    } finally {
      setBusy(false);
    }
  }
  if (s.locked) return null;
  if (!lines) return <span role="status">{error || 'Reading page text…'}</span>;
  if (!lines.length)
    return (
      <p>
        No selectable text found.{' '}
        <Link to={'/ocr/?source=' + encodeURIComponent(s.fileId)}>
          Recognize this document in OCR Studio
        </Link>
      </p>
    );
  return (
    <>
      <label>
        Pick text on page {page + 1}
        <select
          style={{ maxWidth: 'min(280px,72vw)' }}
          value=""
          onChange={(e) => {
            if (e.target.value) pick(lines[Number(e.target.value)]);
          }}
        >
          <option value="">Choose detected text…</option>
          {lines.slice(0, 500).map((line, i) => (
            <option key={i} value={i}>
              {line.slice(0, 130)}
            </option>
          ))}
        </select>
      </label>
      {lines.length > 500 && <small>Showing the first 500 runs.</small>}
      <button disabled={busy} onClick={() => void toWriter()}>
        Edit page text in Writer
      </button>
      <small>
        Writer creates a text-only copy in extraction order, without page layout or graphics.
      </small>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
