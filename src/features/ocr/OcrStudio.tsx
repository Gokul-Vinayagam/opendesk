import { StudioTitle, DropTarget } from '../../components/Suite';
import { Camera, FolderOpen, ScanText, Download } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { getFile } from '../../lib/storage';
import { useOcrProject } from './useOcrProject';
import { useOcrJobs } from './useOcrJobs';
import { inputTypes } from './import';
import OcrPages from './OcrPages';
import OcrSettings from './OcrSettings';
import OcrPreview from './OcrPreview';
import OcrEditor from './OcrEditor';
import OcrGuard from './OcrGuard';
import type { ExportFormat } from './export';
import './ocr.css';
export default function OcrStudio() {
  const [params, setParams] = useSearchParams();
  const { project, update, status, error, forked, retry } = useOcrProject(params.get('id'));
  const jobs = useOcrJobs(project, update);
  const [active, setActive] = useState(0);
  const [format, setFormat] = useState<ExportFormat>('pdf');
  const input = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const imported = useRef(false);
  useEffect(() => {
    if (
      project &&
      status === 'Saved' &&
      !jobs.busy &&
      (!params.get('id') || (forked && params.get('id') !== project.id))
    )
      setParams({ id: project.id }, { replace: true });
  }, [project, status, jobs.busy, params, setParams, forked]);
  useEffect(() => {
    const source = params.get('source');
    if (!project || !source || imported.current) return;
    imported.current = true;
    void getFile(source).then((file) => {
      if (file) return jobs.add([new File([file.blob], file.name, { type: file.type })]);
    });
  }, [params, project, jobs]);
  const change: typeof update = (fn) => update(fn);
  const edit = (fn: Parameters<typeof update>[0]) => {
    void change(fn).catch(() => {});
  };
  const page = project?.pages[active];
  const selected = project?.pages.filter((p) => p.selected) ?? [];
  const ready = selected.length > 0 && selected.every((p) => p.lines && p.image);
  return (
    <div
      className="content suite-page ocr-studio"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (!jobs.busy) void jobs.add(Array.from(e.dataTransfer.files));
      }}
    >
      <div className="suite-head">
        <StudioTitle app="ocr">Turn scans into searchable, editable text.</StudioTitle>{' '}
        <span role="status" aria-label="Project save status">
          {status}
        </span>
      </div>
      {forked && (
        <p role="alert">The original changed. Your scan edits are saved in a separate project.</p>
      )}
      {error && (
        <p role="alert">
          {error}{' '}
          {project && <button onClick={() => void retry().catch(() => {})}>Retry save</button>}
        </p>
      )}
      {project && (
        <>
          <div className="ocr-command">
            <label className="ocr-project-name">
              Project name{' '}
              <input
                value={project.name}
                disabled={jobs.busy}
                onChange={(e) => edit((p) => ({ ...p, name: e.target.value }))}
              />
            </label>
            <div className="ocr-toolbar">
              <button
                className="primary-button"
                disabled={jobs.busy}
                onClick={() => input.current?.click()}
              >
                <FolderOpen size={17} /> Import scans
              </button>
              <button
                className="secondary-button"
                disabled={jobs.busy}
                onClick={() => camera.current?.click()}
              >
                <Camera size={17} /> Camera / photo
              </button>
              <button
                className="primary-button"
                disabled={jobs.busy || !selected.length || !project.languages.length}
                onClick={() => {
                  if (
                    selected.some((p) =>
                      p.lines?.some((l) => l.verified || l.original !== l.text),
                    ) &&
                    !confirm(
                      'Recognize these pages again? This replaces verified lines and manual text corrections on the selected pages.',
                    )
                  )
                    return;
                  void jobs.recognize();
                }}
              >
                <ScanText size={17} /> Recognize selected ({selected.length})
              </button>
              <button
                className="secondary-button"
                disabled={jobs.busy || !project.languages.length}
                onClick={() => void jobs.prepareOffline()}
              >
                <Download size={17} /> Prepare offline languages
              </button>
            </div>
          </div>
          <input
            ref={input}
            className="sr-only"
            type="file"
            multiple
            accept={inputTypes}
            aria-label="Import OCR scans"
            onChange={(e) => {
              if (e.target.files) void jobs.add(Array.from(e.target.files));
              e.target.value = '';
            }}
          />
          <input
            ref={camera}
            className="sr-only"
            type="file"
            accept="image/*"
            capture="environment"
            aria-label="Capture OCR scan"
            onChange={(e) => {
              if (e.target.files) void jobs.add(Array.from(e.target.files));
              e.target.value = '';
            }}
          />
          {jobs.busy && (
            <div className="ocr-progress" role="status">
              <span>{jobs.progress.stage}</span>
              <progress max="1" value={jobs.progress.fraction} aria-label="OCR progress" />
              <button className="secondary-button" onClick={jobs.cancel}>
                Cancel processing
              </button>
            </div>
          )}
          {jobs.message && (
            <p role="status" className="ocr-message">
              {jobs.message}
            </p>
          )}
          <OcrSettings project={project} page={page} disabled={jobs.busy} update={edit} />
          {!project.pages.length ? (
            <DropTarget
              title="Drop scans here"
              disabled={jobs.busy}
              onClick={() => input.current?.click()}
            >
              PDF, PNG, JPEG, WebP or BMP · Originals stay unchanged
            </DropTarget>
          ) : (
            <>
              <OcrPages
                project={project}
                busy={jobs.busy}
                active={active}
                setActive={setActive}
                edit={edit}
              />
              {page && (
                <div className="ocr-workspace">
                  <OcrPreview page={page} />
                  <OcrEditor project={project} page={page} disabled={jobs.busy} update={edit} />
                </div>
              )}
              <section className="ocr-export" aria-label="Export recognized text">
                <h2>Export a copy</h2>
                <p>
                  Searchable PDF keeps the processed page image with an invisible Unicode text
                  layer. DOCX exports text in reading order; it does not reconstruct exact layouts,
                  tables or fonts. Only selected, recognized pages are exported.
                </p>
                <div className="ocr-toolbar">
                  <label>
                    Export format{' '}
                    <select
                      value={format}
                      onChange={(e) => setFormat(e.target.value as ExportFormat)}
                    >
                      <option value="pdf">Searchable PDF</option>
                      <option value="txt">Plain text (TXT)</option>
                      <option value="json">Coordinates and confidence (JSON)</option>
                      <option value="docx">Editable text (DOCX)</option>
                    </select>
                  </label>
                  <button
                    className="primary-button"
                    disabled={jobs.busy || !ready}
                    onClick={() => void jobs.exportResult(format)}
                  >
                    Export copy
                  </button>
                </div>
              </section>
            </>
          )}
          <OcrGuard
            pending={jobs.busy || status === 'Saving…' || status === 'Save failed'}
            cancel={jobs.cancel}
            retry={retry}
          />
          <p className="ocr-note">
            Projects and page images are stored only in this browser. Download exports as backups.
            Recognition is probabilistic: check names, numbers and low-confidence text. Handwriting,
            complex tables and reading order may need correction.
          </p>
        </>
      )}
      <Link className="text-button" to="/">
        Back to files
      </Link>
    </div>
  );
}
