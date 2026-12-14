import { useState } from 'react';
import { downloadFile } from '../../lib/storage';
import { fileSize } from '../../lib/fileFormat';
import { targets, limitation } from './matrix';
import type { Job, Format, Output } from './types';
import OutputPreview from './OutputPreview';
export default function ConversionJob({
  job,
  busy,
  target,
  source,
  remove,
  retry,
}: {
  job: Job;
  busy: boolean;
  target: (f: Format) => void;
  source: (f: Format) => void;
  remove: () => void;
  retry: () => void;
}) {
  const [preview, setPreview] = useState<Output>();
  return (
    <article className="conversion-job" aria-label={'Conversion ' + job.file.name}>
      <header>
        <div>
          <strong>{job.file.name}</strong>
          <small>
            {fileSize(job.file.size)} · {job.source.toUpperCase()}
          </small>
        </div>
        <span className={'converter-status ' + job.status} role="status">
          {job.status === 'working'
            ? job.progress
            : job.status === 'done'
              ? 'Validated and saved'
              : job.status}
        </span>
      </header>
      <div className="converter-job-controls">
        <label>
          Source format
          <select
            aria-label={'Source for ' + job.file.name}
            disabled={busy || job.status === 'done'}
            value={job.source}
            onChange={(e) => source(e.target.value as Format)}
          >
            {job.source === 'unknown' && <option value="unknown">Unknown</option>}
            {[
              'docx',
              'doc',
              'odt',
              'rtf',
              'txt',
              'html',
              'md',
              'pdf',
              'opendoc',
              'xlsx',
              'xls',
              'csv',
              'tsv',
              'ods',
              'json',
              'xml',
              'pptx',
              'odp',
              'png',
              'jpg',
              'webp',
              'svg',
              'bmp',
              'tiff',
              'zip',
            ].map((f) => (
              <option key={f} value={f}>
                {f.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
        <span aria-hidden="true">→</span>
        <label>
          Destination
          <select
            aria-label={'Output for ' + job.file.name}
            disabled={busy}
            value={job.target}
            onChange={(e) => target(e.target.value as Format)}
          >
            {targets(job.source).map((f) => (
              <option key={f} value={f}>
                {job.source === 'zip' ? 'Extract files' : f.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
        <button disabled={busy} onClick={remove}>
          Remove
        </button>
        {(job.status === 'failed' || job.status === 'cancelled') && (
          <button disabled={busy} onClick={retry}>
            Retry conversion
          </button>
        )}
      </div>
      <p className="converter-note">{limitation(job.source, job.target)}</p>
      {job.status === 'working' && <progress aria-label={'Working on ' + job.file.name} />}{' '}
      {job.error && <p role="alert">{job.error}</p>}
      {job.result && (
        <>
          <p className="converter-sizes">
            Original: {fileSize(job.file.size)} → Output:{' '}
            {fileSize(job.result.outputs.reduce((n, o) => n + o.blob.size, 0))} ·{' '}
            {job.result.outputs.length} file(s)
          </p>
          <details>
            <summary>Conversion notes</summary>
            <ul>
              {job.result.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </details>
          <ul className="converter-results">
            {job.result.outputs.map((o, i) => (
              <li key={i}>
                <span>{o.name}</span>
                <button
                  onClick={() =>
                    downloadFile({
                      id: 'download',
                      name: o.name,
                      type: o.blob.type,
                      size: o.blob.size,
                      blob: o.blob,
                      starred: false,
                      updatedAt: Date.now(),
                    })
                  }
                >
                  Download {i + 1}
                </button>
                {/^(text\/|application\/(json|xml)|image\/(png|jpeg|webp|bmp))/.test(
                  o.blob.type,
                ) && <button onClick={() => setPreview(o)}>Preview {i + 1}</button>}
              </li>
            ))}
          </ul>
        </>
      )}
      {preview && <OutputPreview output={preview} close={() => setPreview(undefined)} />}
    </article>
  );
}
