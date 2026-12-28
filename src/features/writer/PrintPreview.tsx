import { useEffect, useState } from 'react';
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
  const print = () => {
    const popup = window.open('', '_blank');
    if (!popup) return;
    popup.document.title = 'OpenDesk print';
    const style = popup.document.createElement('style');
    style.textContent = `@page{size:${preview.width}px ${preview.height}px;margin:0}body{margin:0}img{display:block;width:100%;break-after:page}`;
    popup.document.head.append(style);
    const images = urls.map((src) => {
      const img = popup.document.createElement('img');
      img.src = src;
      popup.document.body.append(img);
      return img;
    });
    void Promise.all(images.map((img) => img.decode())).then(() => {
      popup.focus();
      popup.print();
    });
  };
  return (
    <WriterDialog title="Print preview" close={close}>
      <p>
        {urls.length} page(s). Paper appearance is preserved; PDF exports also include searchable
        text.
      </p>
      <button onClick={print}>Print pages</button>
      <button onClick={() => toggle(!spread)}>{spread ? 'Single page' : 'Multiple pages'}</button>
      <div className="writer-print-pages" data-spread={spread}>
        {urls.map((src, i) => (
          <img key={src} src={src} alt={'Print page ' + (i + 1)} />
        ))}
      </div>
    </WriterDialog>
  );
}
