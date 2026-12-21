import { useEffect, useState } from 'react';
import type { Studio } from '../useStudio';
import type { PDFDocumentProxy } from 'pdfjs-dist';
type Target = { url: string } | { index: number } | { missing: true };
async function resolveLink(pdf: PDFDocumentProxy, item: unknown): Promise<Target> {
  const missing = { missing: true } as const;
  if (!item || typeof item !== 'object') return missing;
  try {
    if ('url' in item && typeof item.url === 'string') {
      const url = new URL(item.url);
      return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password
        ? { url: url.href }
        : missing;
    }
    if (!('dest' in item)) return missing;
    const dest: unknown =
      typeof item.dest === 'string' ? await pdf.getDestination(item.dest) : item.dest;
    if (!Array.isArray(dest) || !dest.length) return missing;
    const first: unknown = dest[0];
    if (typeof first === 'number' && Number.isInteger(first) && first >= 0 && first < pdf.numPages)
      return { index: first };
    if (
      first &&
      typeof first === 'object' &&
      'num' in first &&
      'gen' in first &&
      typeof first.num === 'number' &&
      typeof first.gen === 'number'
    ) {
      return { index: await pdf.getPageIndex({ num: first.num, gen: first.gen }) };
    }
  } catch {
    return missing;
  }
  return missing;
}
export default function References({ s }: { s: Studio }) {
  const { pdf } = s;
  const { page, selectPage } = s.reader;
  const [links, show] = useState<Target[]>();
  const [message, report] = useState('Reading page links…');
  useEffect(() => {
    let active = true;
    async function read() {
      if (!pdf) return;
      const items: unknown[] = await (await pdf.getPage(page + 1)).getAnnotations();
      const live = items.filter(
        (a) => a && typeof a === 'object' && 'subtype' in a && a.subtype === 'Link',
      );
      const targets: Target[] = [];
      for (const item of live.slice(0, 300)) {
        if (!active) return;
        targets.push(await resolveLink(pdf, item));
      }
      if (active) {
        report(
          live.length > 300
            ? 'Showing the first 300 links on this page.'
            : live.length
              ? ''
              : 'No embedded links on this page.',
        );
        show(targets);
      }
    }
    void read().catch(() => {
      if (active) report('Could not read links on this page.');
    });
    return () => {
      active = false;
    };
  }, [pdf, page]);
  return (
    <>
      <strong>Cross-references · page {page + 1}</strong>
      {message && <span role="status">{message}</span>}
      {links?.map((t, i) =>
        'index' in t ? (
          <button key={i} onClick={() => selectPage(t.index)}>
            Link {i + 1} · Go to page {t.index + 1}
          </button>
        ) : 'url' in t ? (
          <a href={t.url} key={i} target="_blank" rel="noopener noreferrer">
            Open external link {i + 1} · {t.url}
          </a>
        ) : (
          <span key={i}>Link {i + 1} · unavailable or blocked</span>
        ),
      )}
    </>
  );
}
