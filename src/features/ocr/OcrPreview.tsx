import { useEffect, useState } from 'react';
import { getAsset } from './assets';
import { renderSource } from './import';
import { preprocess } from './preprocess';
import type { OcrPage } from './types';
export default function OcrPreview({
  page,
  compact = false,
}: {
  page: OcrPage;
  compact?: boolean;
}) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'original' | 'processed'>('processed');
  const [zoom, setZoom] = useState(100);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl = '';
    const load = async () => {
      const source =
        mode === 'processed' && page.image
          ? await getAsset(page.image)
          : await renderSource(page, controller.signal, compact ? 200_000 : 12_000_000);
      const blob =
        compact || (mode === 'processed' && !page.image)
          ? (
              await preprocess(
                source,
                compact ? { ...page.settings, rotation: 0 } : page.settings,
                controller.signal,
                compact ? 200_000 : 12_000_000,
              )
            ).blob
          : source;
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
      setError('');
    };
    void load().catch(() => {
      if (!controller.signal.aborted)
        setError('Preview unavailable. Reimport a readable source file.');
    });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [page, mode, compact]);
  return (
    <div className={compact ? 'ocr-thumbnail' : 'ocr-preview'}>
      {!compact && (
        <div className="ocr-preview-controls">
          <label>
            Preview{' '}
            <select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
              <option value="original">Before processing</option>
              <option value="processed">After processing</option>
            </select>
          </label>
          <label>
            Zoom{' '}
            <input
              type="range"
              min="50"
              max="200"
              step="25"
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
            />{' '}
            {zoom}%
          </label>
        </div>
      )}
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <div className="ocr-image-scroll">
          {url ? (
            <img
              src={url}
              style={{ width: compact ? '100%' : zoom + '%' }}
              alt={`${page.name}, page ${page.number}${compact ? ' thumbnail' : ' preview'}`}
            />
          ) : (
            <span role="status">Rendering preview…</span>
          )}
        </div>
      )}
    </div>
  );
}
