import { StudioTitle, DropTarget } from '../../components/Suite';
import { Plus, ArrowRightLeft, Download, History } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getFile } from '../../lib/storage';
import { fileSize } from '../../lib/fileFormat';
import { targets } from './matrix';
import { useConverter } from './useConverter';
import ConversionJob from './ConversionJob';
import ConverterSettings from './ConverterSettings';
import Compatibility from './Compatibility';
import WriterGuard from '../writer/WriterGuard';
import '../writer/writer.css';
import './converter.css';
export default function ConverterStudio() {
  const state = useConverter();
  const input = useRef<HTMLInputElement>(null);
  const [params] = useSearchParams();
  const source = params.get('source');
  const loaded = useRef<string>();
  useEffect(() => {
    if (source && loaded.current !== source) {
      loaded.current = source;
      void getFile(source).then((file) => {
        if (file) state.add([new File([file.blob], file.name, { type: file.type })]);
      });
    }
  }, [source, state]);
  const done = state.jobs.filter((j) => j.status === 'done').length;
  return (
    <section
      className="content suite-page converter"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (!state.busy) state.add(Array.from(e.dataTransfer.files));
      }}
    >
      <div className="suite-head">
        <StudioTitle app="convert">
          Change formats locally. Your originals stay untouched.
        </StudioTitle>{' '}
        <button
          className="primary-button"
          disabled={state.busy}
          onClick={() => input.current?.click()}
        >
          <Plus size={18} /> Add files
        </button>
      </div>
      <input
        ref={input}
        type="file"
        multiple
        className="sr-only"
        aria-label="Choose files to convert"
        disabled={state.busy}
        onChange={(e) => {
          state.add(Array.from(e.target.files ?? []));
          e.target.value = '';
        }}
      />
      {!state.jobs.length && (
        <DropTarget
          title="Drop files here"
          disabled={state.busy}
          onClick={() => input.current?.click()}
        >
          Choose up to 50 files · 30 MB each
        </DropTarget>
      )}
      <div className="convert-config">
        <Compatibility />
        <details className="converter-options">
          <summary>Settings, presets and batch names</summary>
          <ConverterSettings
            value={state.options}
            change={state.setOptions}
            disabled={state.busy}
          />
        </details>
      </div>
      {state.jobs.length > 0 && (
        <div className="converter-queue-actions">
          <strong>
            {state.jobs.length} queued · {done} complete
          </strong>
          <button
            className="primary-button"
            disabled={state.busy || !state.jobs.some((j) => j.status !== 'done')}
            onClick={() => void state.run()}
          >
            <ArrowRightLeft size={17} /> Convert queue
          </button>
          {state.busy && <button onClick={state.cancel}>Cancel processing</button>}
          <button disabled={state.busy || !done} onClick={() => void state.bulk()}>
            <Download size={17} /> Download all as ZIP
          </button>
          <button disabled={state.busy || !state.jobs.length} onClick={state.clear}>
            Clear queue
          </button>
          <Link to="/">All files</Link>
        </div>
      )}
      {state.error && <p role="alert">{state.error}</p>}
      <div className="converter-queue">
        {state.jobs.map((job) => (
          <ConversionJob
            key={job.id}
            job={job}
            busy={state.busy}
            target={(f) => state.setTarget(job.id, f)}
            source={(f) =>
              state.update(job.id, { source: f, target: targets(f)[0], status: 'queued' })
            }
            remove={() => state.remove(job.id)}
            retry={() => void state.run(job.id)}
          />
        ))}
      </div>
      <h2>
        <History size={18} /> Recent conversions
      </h2>
      <div className="converter-history">
        {state.history.length ? (
          state.history.map((h) => (
            <div key={h.id}>
              <strong>{h.name}</strong>
              <span>
                {h.source.toUpperCase()} → {h.target.toUpperCase()} · {fileSize(h.size)}
              </span>
              <Link to="/">Find {h.files.length} saved copies</Link>
            </div>
          ))
        ) : (
          <p>Completed results are saved to All files. History stays on this device.</p>
        )}
      </div>
      <WriterGuard pending={state.busy} flush={() => Promise.resolve()} cancel={state.cancel} />
    </section>
  );
}
