import { useState } from 'react';
import type { OcrProject } from './types';
import OcrPreview from './OcrPreview';
export default function OcrPages({
  project,
  busy,
  active,
  setActive,
  edit,
}: {
  project: OcrProject;
  busy: boolean;
  active: number;
  setActive: (value: number) => void;
  edit: (change: (value: OcrProject) => OcrProject) => void;
}) {
  const [windowStart, setWindowStart] = useState(0);
  const selected = project.pages.filter((p) => p.selected);
  return (
    <>
      {' '}
      <div className="ocr-selection">
        <label>
          <input
            type="checkbox"
            disabled={busy}
            checked={project.pages.every((p) => p.selected)}
            onChange={(e) =>
              edit((p) => ({
                ...p,
                pages: p.pages.map((item) => ({ ...item, selected: e.target.checked })),
              }))
            }
          />
          Select all pages
        </label>
        <span>
          {project.pages.length} pages · {selected.length} selected
        </span>
        <button
          disabled={busy}
          onClick={() =>
            edit((p) => ({
              ...p,
              pages: p.pages.map((item) => ({
                ...item,
                selected: !item.lines || !!item.error,
              })),
            }))
          }
        >
          Select unfinished
        </button>
      </div>
      <div className="ocr-pages" aria-label="OCR pages">
        {project.pages.slice(windowStart, windowStart + 6).map((item, index) => (
          <div
            className={`ocr-page-card ${active === windowStart + index ? 'active' : ''}`}
            key={item.id}
          >
            <label>
              <input
                type="checkbox"
                aria-label={`Select OCR page ${windowStart + index + 1}`}
                disabled={busy}
                checked={item.selected}
                onChange={(e) =>
                  edit((p) => ({
                    ...p,
                    pages: p.pages.map((old) =>
                      old.id === item.id ? { ...old, selected: e.target.checked } : old,
                    ),
                  }))
                }
              />
              Page {windowStart + index + 1}
            </label>
            <button
              aria-label={`Preview OCR page ${windowStart + index + 1}`}
              onClick={() => setActive(windowStart + index)}
            >
              <OcrPreview compact page={item} />
              <span>
                {item.name} · {item.number}
              </span>
              <small>
                {item.error ? 'Needs attention' : item.lines ? 'Recognized' : 'Ready to recognize'}
              </small>
            </button>
          </div>
        ))}
      </div>
      {project.pages.length > 6 && (
        <div className="ocr-toolbar">
          <button
            disabled={windowStart === 0}
            onClick={() => setWindowStart(Math.max(0, windowStart - 6))}
          >
            Previous thumbnails
          </button>
          <span>
            {windowStart + 1}–{Math.min(windowStart + 6, project.pages.length)}
          </span>
          <button
            disabled={windowStart + 6 >= project.pages.length}
            onClick={() => setWindowStart(windowStart + 6)}
          >
            Next thumbnails
          </button>
        </div>
      )}
    </>
  );
}
