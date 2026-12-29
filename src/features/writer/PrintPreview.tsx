import { orderPages, printSheets } from './printOrder';
import { useWords } from '../../lib/locale';
import { createTextFile, downloadFile } from '../../lib/storage';
import { selectedPdf } from './pdfExport';
import { useEffect, useState, useRef } from 'react';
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
  const [perSheet, layout] = useState(1);
  const { sheets, width, height, columns, rows } = printSheets(
    chosen,
    perSheet,
    preview.width,
    preview.height,
  );
  const grid = {
    display: 'grid',
    gridTemplateColumns: 'repeat(' + columns + ',minmax(0,1fr))',
    gridTemplateRows: 'repeat(' + rows + ',minmax(0,1fr))',
    aspectRatio: width + '/' + height,
    background: 'white',
  };
  const t = useWords(),
    job = useRef<AbortController>(),
    [progress, status] = useState('');
  useEffect(() => () => job.current?.abort(), []);
  async function savePdf() {
    const ctrl = new AbortController();
    job.current = ctrl;
    warn('');
    status('Preparing PDF…');
    try {
      const blob = await selectedPdf(preview, chosen, perSheet, ctrl.signal, status);
      ctrl.signal.throwIfAborted();
      downloadFile({
        ...createTextFile(preview.title + ' - selection.pdf'),
        type: blob.type,
        size: blob.size,
        blob,
      });
    } catch (e) {
      if (!ctrl.signal.aborted) warn(e instanceof Error ? e.message : 'PDF export failed.');
    } finally {
      status('');
    }
  }
  const print = () => {
    const popup = window.open('', '_blank');
    if (!popup) return warn('Allow pop-ups to open the print window.');
    warn('');
    popup.document.title = 'OpenDesk print';
    const style = popup.document.createElement('style');
    style.textContent =
      '@page{size:' +
      width +
      'px ' +
      height +
      'px;margin:0}body{margin:0}section{break-inside:avoid;width:100%}section+section{break-before:page}img{display:block;object-fit:contain;width:100%;height:100%}';
    popup.document.head.append(style);
    const images = sheets.flatMap((sheet) => {
      const block = popup.document.createElement('section');
      Object.assign(block.style, grid);
      popup.document.body.append(block);
      return sheet.map((n) => {
        const img = popup.document.createElement('img');
        img.src = urls[n - 1];
        block.append(img);
        return img;
      });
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
      <fieldset disabled={!!progress}>
        <legend>Print and PDF settings</legend>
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
        <label>
          Pages per sheet
          <select value={perSheet} onChange={(e) => layout(Number(e.target.value))}>
            {[1, 2, 4].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        {perSheet > 1 && (
          <p role="status">
            {sheets.length} {sheets.length === 1 ? 'sheet' : 'sheets'} · Use one page per sheet in
            the system print dialog.
          </p>
        )}
        {!chosen.length ? (
          <p role="alert">Choose pages between 1 and {urls.length}.</p>
        ) : (
          <span>{chosen.length} selected </span>
        )}
        {issue && <p role="alert">{issue}</p>}
        <button disabled={!chosen.length} onClick={print}>
          Print pages
        </button>
        <button disabled={!chosen.length} onClick={() => void savePdf()}>
          {t('Download selected PDF')}
        </button>
      </fieldset>
      {progress && (
        <>
          <span role="status">{progress}</span>
          <button onClick={() => job.current?.abort()}>Cancel PDF</button>
        </>
      )}
      <button onClick={() => toggle(!spread)}>{spread ? 'Single page' : 'Multiple pages'}</button>
      <div className="writer-print-pages" data-spread={spread}>
        {sheets.map((sheet, i) => (
          <div key={i} style={grid}>
            {sheet.map((n) => (
              <img
                style={{ height: '100%', objectFit: 'contain' }}
                loading="lazy"
                decoding="async"
                key={n}
                src={urls[n - 1]}
                alt={'Print page ' + n}
              />
            ))}
          </div>
        ))}
      </div>
    </WriterDialog>
  );
}
