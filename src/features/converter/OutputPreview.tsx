import { useEffect, useState } from 'react';
import WriterDialog from '../writer/WriterDialog';
import type { Output } from './types';
export default function OutputPreview({ output, close }: { output: Output; close: () => void }) {
  const [text, setText] = useState('Loading preview…');
  const [url] = useState(() => URL.createObjectURL(output.blob));
  const image = /^image\/(png|jpeg|webp|bmp)/.test(output.blob.type);
  useEffect(() => {
    let active = true;
    if (!image)
      void output.blob
        .slice(0, 20000)
        .text()
        .then((t) => {
          if (active) setText(t);
        });
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [output, image, url]);
  return (
    <WriterDialog title={'Preview: ' + output.name} close={close}>
      {image ? (
        <img className="converter-preview-image" src={url} alt={output.name} />
      ) : (
        <>
          <p>Text preview (first 20 KB). HTML and XML are shown as source and never executed.</p>
          <pre className="converter-preview-text">{text}</pre>
        </>
      )}
    </WriterDialog>
  );
}
