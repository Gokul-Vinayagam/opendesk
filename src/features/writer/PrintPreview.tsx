import { orderPages } from './printOrder';
import { useEffect, useState } from 'react';
import { pageSelection } from './pagination';
import WriterDialog from './WriterDialog';
import type { PrintPages } from './pdfExport';
export default function PrintPreview({
  preview,
  close,
}: {
  preview: PrintPages;
  close: () => void;
}) {
  const [spread, toggle] = useState(!!preview.spread);
  const [urls] = useState<string[]>(() => preview.pages.map((blob) => URL.createObjectURL(blob)));
  useEffect(() => {
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [urls]);
  const [range, select] = useState(''),
    [issue, warn] = useState('');
  const [side, choose] = useState('all'),
    [reverse, flip] = useState(false);
  const chosen = orderPages(pageSelection(range, urls.length), side, reverse);
  const print = () => {
    const popup = window.open('', '_blank');
    if (!popup) return warn('Allow pop-ups to open the print window.');
    warn('');
    popup.document.title = 'OpenDesk print';
    const style = popup.document.createElement('style');
    style.textContent = `@page{size:${preview.width}px ${preview.height}px;margin:0}body{margin:0}img{display:block;width:100%;break-after:page}`;
    popup.document.head.append(style);
    const images = chosen
      .map((i) => urls[i - 1])
      .map((src) => {
        const img = popup.document.createElement('img');
        img.src = src;
        popup.document.body.append(img);
        return img;
      });
    void Promise.all(images.map((img) => img.decode()))
      .then(() => {
        popup.focus();
        popup.print();
      })
      .catch(() => warn('One or more pages could not be loaded. Reopen print preview.'));
  };
  return (
    <WriterDialog title="Print preview" close={close}>
      <p>
        {urls.length} page(s). Paper appearance is preserved. PDF exports also include searchable
        text.
      </p>
      <label>
        Page range{' '}
        <input
          value={range}
          placeholder="All pages or 1, 3-5"
          onChange={(e) => select(e.target.value)}
        />
      </label>
      <label>
        Print sides
        <select value={side} onChange={(e) => choose(e.target.value)}>
          <option value="all">All selected pages</option>
          <option value="odd">Odd pages only</option>
          <option value="even">Even pages only</option>
        </select>
      </label>
      <label>
        <input type="checkbox" checked={reverse} onChange={(e) => flip(e.target.checked)} />
        Reverse page order
      </label>
      {!chosen.length ? (
        <p role="alert">Choose pages between 1 and {urls.length}.</p>
      ) : (
        <span>{chosen.length} selected </span>
      )}
      {issue && <p role="alert">{issue}</p>}
      <button disabled={!chosen.length} onClick={print}>
        Print pages
      </button>
      <button onClick={() => toggle(!spread)}>{spread ? 'Single page' : 'Multiple pages'}</button>
      <div className="writer-print-pages" data-spread={spread}>
        {chosen.map((n) => (
          <img loading="lazy" decoding="async" key={n} src={urls[n - 1]} alt={'Print page ' + n} />
        ))}
      </div>
    </WriterDialog>
  );
}
