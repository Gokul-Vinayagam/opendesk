import { useEffect, useRef, useState } from 'react';
import { getDocument } from '../../../lib/pdfRenderer';
function Page({ blob, page, label }: { blob: Blob; page: number; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [message, set] = useState('Rendering…');
  useEffect(() => {
    let live = true;
    let task: ReturnType<typeof getDocument> | undefined;
    async function paint() {
      const data = await blob.arrayBuffer();
      if (!live) return;
      task = getDocument({ data });
      const doc = await task.promise;
      const p = await doc.getPage(page);
      if (!live) return;
      const canvas = ref.current!,
        size = p.getViewport({ scale: 1 });
      const viewport = p.getViewport({ scale: Math.min(800 / size.width, 1100 / size.height) });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await p.render({ canvas, viewport }).promise;
      if (live) set('');
    }
    void paint().catch(() => {
      if (live) set('Preview unavailable. Check this page in PDF Studio.');
    });
    return () => {
      live = false;
      void task?.destroy();
    };
  }, [blob, page]);
  return (
    <div>
      {message}
      <canvas
        aria-label={label + ' ' + page}
        ref={ref}
        style={{ display: message ? 'none' : 'block', width: '100%' }}
      />
    </div>
  );
}
export default function PagePair({
  pair,
  page,
  before,
  after,
}: {
  pair: { left: Blob; right: Blob };
  page: number;
  before: string;
  after: string;
}) {
  return (
    <div className="pair">
      {before ? (
        <Page label="Workspace page" blob={pair.left} page={page} />
      ) : (
        <p>No workspace page. Select to append.</p>
      )}
      {after ? (
        <Page label="Incoming page" blob={pair.right} page={page} />
      ) : (
        <p>No incoming page. Select to remove.</p>
      )}
    </div>
  );
}
