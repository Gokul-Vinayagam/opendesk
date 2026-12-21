import { useState } from 'react';
import type { Studio } from '../useStudio';
import { defaults } from '../../converter/types';
export default function Photos({ s }: { s: Studio }) {
  const [files, choose] = useState<File[]>([]);
  function build() {
    s.produce('photos', async (signal, progress) => {
      const { convertImage, imagesToPdf } = await import('../../converter/images');
      const images: Blob[] = [];
      let size = 0;
      for (const f of files) {
        signal.throwIfAborted();
        const ext =
          f.type === 'image/jpeg'
            ? 'jpg'
            : f.type === 'image/png'
              ? 'png'
              : f.type === 'image/webp'
                ? 'webp'
                : null;
        if (!ext) throw Error('Choose a PNG, JPEG or WebP image.');
        const { outputs } = await convertImage(f, ext, 'png', defaults, signal, (m) =>
          progress('Photo ' + (images.length + 1) + ' / ' + files.length + ' · ' + m),
        );
        size += outputs[0].blob.size;
        if (size > 64000000)
          throw Error('Use smaller groups of photos. The processed images exceed 64 MB.');
        images.push(outputs[0].blob);
      }
      const pdf = await imagesToPdf(images, signal, progress);
      return pdf.arrayBuffer();
    });
  }
  const large = files.length > 40 || files.reduce((sum, f) => sum + f.size, 0) > 64000000;
  return (
    <>
      <label>
        Photos in page order
        <input
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => choose(Array.from(e.target.files ?? []))}
        />
      </label>
      <p>
        {large
          ? 'Select up to 40 photos totaling 64 MB or less.'
          : 'Creates a separate PDF with one photo per page.'}
      </p>
      <button disabled={!files.length || large} onClick={build}>
        Create photo PDF
      </button>
    </>
  );
}
