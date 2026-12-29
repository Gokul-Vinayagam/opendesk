import Uncertain from './Uncertain';
import Handwriting from './Handwriting';
import TableReview from './TableReview';
import { useState } from 'react';
import { correctPage, corrected, pageText, type OcrPage, type OcrProject } from './types';
export default function OcrEditor({
  project,
  page,
  disabled,
  update,
}: {
  project: OcrProject;
  page: OcrPage;
  disabled: boolean;
  update: (change: (p: OcrProject) => OcrProject) => void;
}) {
  const [documentMode, setDocumentMode] = useState(false);
  const pages = documentMode ? project.pages.filter((p) => p.lines) : [page];
  return (
    <section className="ocr-editor" aria-label="OCR text editor">
      <div className="ocr-editor-head">
        <h2>Recognized text</h2>
        <label>
          <input
            type="checkbox"
            checked={documentMode}
            onChange={(e) => setDocumentMode(e.target.checked)}
          />
          All pages
        </label>
      </div>
      <p>
        Correct each page below. Existing line boxes are retained; added lines use approximate
        positions. Corrections change the searchable layer, not the scanned image.
      </p>
      <Uncertain project={project} disabled={disabled} update={update} />
      {pages.map((item) => (
        <div key={item.id}>
          <h3>
            {item.name} · Page {item.number}
          </h3>
          <p>
            {item.lines
              ? `Confidence ${Math.round(item.confidence ?? 0)}% · ${corrected(item) ? 'Manually corrected' : 'Recognized'}`
              : 'Recognize this page to begin editing.'}
          </p>
          {item.image && !documentMode && (
            <Handwriting
              key={item.image}
              page={item}
              project={project}
              disabled={disabled}
              update={update}
            />
          )}
          {item.lines?.length && !documentMode ? (
            <TableReview pages={project.pages} page={item} disabled={disabled} />
          ) : null}
          {item.detectedScript && (
            <p>
              Detected script: {item.detectedScript}. Choose the matching languages in processing
              settings.
            </p>
          )}
          {item.error && <p role="alert">{item.error}</p>}
          <textarea
            aria-label={`Recognized text page ${project.pages.indexOf(item) + 1}`}
            disabled={disabled || !item.lines}
            value={pageText(item)}
            onChange={(e) =>
              update((p) => ({
                ...p,
                pages: p.pages.map((old) =>
                  old.id === item.id ? correctPage(old, e.target.value) : old,
                ),
              }))
            }
            spellCheck
          />
          {item.lines && (
            <details>
              <summary>Line confidence and coordinates</summary>
              <ol>
                {item.lines.map((line, index) => (
                  <li key={index} className={line.confidence < 70 ? 'ocr-low-confidence' : ''}>
                    {line.text}{' '}
                    <small>
                      {Math.round(line.confidence)}% · ({line.box.x0}, {line.box.y0})–({line.box.x1}
                      , {line.box.y1}){line.text !== line.original ? ' · Corrected' : ''}
                    </small>
                  </li>
                ))}
              </ol>
            </details>
          )}
        </div>
      ))}
    </section>
  );
}
