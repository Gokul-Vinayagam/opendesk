import { languages, type OcrProject, type OcrPage, type Language, type Processing } from './types';
export default function OcrSettings({
  project,
  page,
  disabled,
  update,
}: {
  project: OcrProject;
  page?: OcrPage;
  disabled: boolean;
  update: (change: (value: OcrProject) => OcrProject) => void;
}) {
  const apply = (settings: Processing, batch = false) =>
    update((p) => ({
      ...p,
      pages: p.pages.map((item) =>
        item.id === page?.id || (batch && item.selected)
          ? { ...item, settings: { ...settings } }
          : item,
      ),
    }));
  return (
    <details className="ocr-settings">
      <summary>
        <span>Languages and processing</span>
        <small className="language-summary">
          {project.languages.length
            ? project.languages
                .slice(0, 2)
                .map((code) => languages[code])
                .join(' + ') +
              (project.languages.length > 2 ? ' + ' + (project.languages.length - 2) : '')
            : 'Choose a language'}
        </small>
      </summary>
      <fieldset disabled={disabled}>
        <legend>Recognition languages</legend>
        <p>
          Choose languages used in the document. Mixed languages are supported; additional models
          use more memory. Language detection is not automatic.
        </p>
        <div className="ocr-languages">
          {Object.entries(languages).map(([code, label]) => (
            <label key={code}>
              <input
                type="checkbox"
                checked={project.languages.includes(code as Language)}
                onChange={(e) =>
                  update((p) => ({
                    ...p,
                    languages: e.target.checked
                      ? [...p.languages, code as Language]
                      : p.languages.filter((l) => l !== code),
                  }))
                }
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      {page && (
        <fieldset disabled={disabled}>
          <legend>Selected page preprocessing</legend>
          <label>
            Text layout{' '}
            <select
              value={page.settings.segmentation ?? 'auto'}
              onChange={(e) =>
                apply({
                  ...page.settings,
                  segmentation: e.target.value as Processing['segmentation'],
                })
              }
            >
              <option value="auto">Automatic</option>
              <option value="sparse">Scattered labels or block handwriting</option>
              <option value="block">One block of text</option>
              <option value="line">Single line</option>
            </select>
          </label>
          {page.settings.segmentation === 'sparse' && (
            <p>
              Experimental for separated, hand-printed letters. Review every line. Cursive
              recognition is unreliable.
            </p>
          )}
          <label>
            Rotation{' '}
            <select
              aria-label="Rotation"
              value={page.settings.rotation}
              onChange={(e) => apply({ ...page.settings, rotation: Number(e.target.value) })}
            >
              {[0, 90, 180, 270].map((a) => (
                <option key={a} value={a}>
                  {a}°
                </option>
              ))}
            </select>
          </label>
          <label>
            Contrast{' '}
            <input
              type="range"
              min="0.5"
              max="2"
              step="0.1"
              value={page.settings.contrast}
              onChange={(e) => apply({ ...page.settings, contrast: Number(e.target.value) })}
            />
            {page.settings.contrast}
          </label>
          <label>
            Threshold (0 = off){' '}
            <input
              type="range"
              min="0"
              max="255"
              value={page.settings.threshold}
              onChange={(e) => apply({ ...page.settings, threshold: Number(e.target.value) })}
            />
            {page.settings.threshold}
          </label>
          <label>
            <input
              type="checkbox"
              checked={page.settings.denoise}
              onChange={(e) => apply({ ...page.settings, denoise: e.target.checked })}
            />
            Denoise (median filter)
          </label>
          <label>
            <input
              type="checkbox"
              checked={page.settings.deskew}
              onChange={(e) => apply({ ...page.settings, deskew: e.target.checked })}
            />
            Automatic deskew
          </label>
          <label>
            <input
              type="checkbox"
              checked={page.settings.orientation}
              onChange={(e) => apply({ ...page.settings, orientation: e.target.checked })}
            />
            Detect page orientation (requires enough printed text)
          </label>
          <button
            type="button"
            className="secondary-button"
            onClick={() => apply(page.settings, true)}
          >
            Apply to all selected pages
          </button>
          <p>
            Settings apply on the next recognition. Re-recognizing replaces corrections on selected
            pages. Saved results retain the image used for recognition.
          </p>
        </fieldset>
      )}
    </details>
  );
}
