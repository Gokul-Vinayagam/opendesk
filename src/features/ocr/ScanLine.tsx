import { useRef, useState, useEffect } from 'react';
import { useWords } from '../../lib/locale';
import { getAsset } from './assets';
import type { OcrPage } from './types';

export default function ScanLine({ page, index }: { page: OcrPage; index: number }) {
  const t = useWords(),
    [zoom, enlarge] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [error, say] = useState('');
  const line = page.lines?.[index],
    id = page.image;
  useEffect(() => {
    let active = true;
    async function draw() {
      if (!id || !line) throw Error();
      const image = await createImageBitmap(await getAsset(id));
      try {
        if (!active || !canvas.current) return;
        if (image.width !== page.width || image.height !== page.height) throw Error();
        const { x0, y0, x1, y1 } = line.box;
        const pad = Math.ceil((y1 - y0) * 0.22);
        const x = Math.max(0, x0 - pad),
          y = Math.max(0, y0 - pad);
        const w = Math.min(image.width, x1 + pad) - x,
          h = Math.min(image.height, y1 + pad) - y;
        if (!(w > 0 && h > 0)) throw Error();
        const scale = Math.min(2, 2000 / w, 250 / h);
        const el = canvas.current;
        el.width = Math.ceil(w * scale);
        el.height = Math.ceil(h * scale);
        const ctx = el.getContext('2d');
        if (!ctx) throw Error();
        ctx.drawImage(image, x, y, w, h, 0, 0, el.width, el.height);
        say('');
      } finally {
        image.close();
      }
    }
    void draw().catch(() => {
      if (active) say('Cannot open this crop. Check the full processed scan.');
    });
    return () => {
      active = false;
    };
  }, [line, id, page.width, page.height]);
  return (
    <div className="ocr-line-crop">
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <>
          <label>
            <input type="checkbox" checked={zoom} onChange={(e) => enlarge(e.target.checked)} />
            {t('Enlarge scan line')}
          </label>
          <div style={{ overflowX: 'auto', maxWidth: '100%', contain: 'inline-size' }}>
            <canvas
              ref={canvas}
              role="img"
              aria-label={'Processed scan · Page ' + page.number + ' · Line ' + (index + 1)}
              style={{ maxWidth: zoom ? 'none' : '100%', height: 'auto', display: 'block' }}
            />
          </div>
        </>
      )}
      {!!line?.words.length && (
        <p style={{ overflowWrap: 'anywhere' }}>
          {[...line.words]
            .sort((a, b) => a.confidence - b.confidence)
            .slice(0, 4)
            .map((w) => w.text + ' (' + Math.round(w.confidence) + '%)')
            .join(' · ')}
        </p>
      )}
    </div>
  );
}
