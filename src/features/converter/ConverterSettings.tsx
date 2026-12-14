import { defaults, type Options } from './types';
export default function ConverterSettings({
  value: o,
  change,
  disabled,
}: {
  value: Options;
  change: (o: Options) => void;
  disabled: boolean;
}) {
  const set = (v: Partial<Options>) => change({ ...o, ...v });
  return (
    <fieldset disabled={disabled} className="converter-settings">
      <legend>Conversion settings</legend>
      <label>
        Preset
        <select
          aria-label="Conversion preset"
          defaultValue="balanced"
          onChange={(e) => {
            const v = e.target.value;
            set(
              v === 'small'
                ? { quality: 0.65, dpi: 96, width: 1600, height: 1600, aspect: true }
                : v === 'print'
                  ? { quality: 0.95, dpi: 192, width: 0, height: 0 }
                  : { ...defaults, pattern: o.pattern, prefix: o.prefix },
            );
          }}
        >
          <option value="balanced">Balanced</option>
          <option value="small">Smaller images</option>
          <option value="print">Print quality</option>
        </select>
      </label>
      <label>
        Maximum width (px)
        <input
          type="number"
          min="0"
          max="8192"
          value={o.width}
          onChange={(e) => set({ width: Math.max(0, Math.min(8192, Number(e.target.value))) })}
        />
      </label>
      <label>
        Maximum height (px)
        <input
          type="number"
          min="0"
          max="8192"
          value={o.height}
          onChange={(e) => set({ height: Math.max(0, Math.min(8192, Number(e.target.value))) })}
        />
      </label>
      <label className="converter-check">
        <input
          type="checkbox"
          checked={o.aspect}
          onChange={(e) => set({ aspect: e.target.checked })}
        />
        Keep aspect ratio
      </label>
      <label>
        JPEG/WebP quality
        <input
          type="range"
          min=".1"
          max="1"
          step=".05"
          value={o.quality}
          onChange={(e) => set({ quality: Number(e.target.value) })}
        />
        <span>{Math.round(o.quality * 100)}%</span>
      </label>
      <label>
        Flatten background
        <input
          type="color"
          value={o.background}
          onChange={(e) => set({ background: e.target.value })}
        />
      </label>
      <label>
        PDF image resolution
        <select
          aria-label="PDF image resolution"
          value={o.dpi}
          onChange={(e) => set({ dpi: Number(e.target.value) })}
        >
          {[72, 96, 144, 192].map((n) => (
            <option key={n} value={n}>
              {n} DPI
            </option>
          ))}
        </select>
      </label>
      <label>
        Spreadsheet text exports
        <select
          aria-label="Spreadsheet text exports"
          value={o.formulaMode}
          onChange={(e) => set({ formulaMode: e.target.value as Options['formulaMode'] })}
        >
          <option value="values">Cached values</option>
          <option value="formulas">Formula expressions</option>
        </select>
      </label>
      <label className="converter-check">
        <input
          type="checkbox"
          checked={o.safeCsv}
          onChange={(e) => set({ safeCsv: e.target.checked })}
        />
        Spreadsheet-safe CSV/TSV text
      </label>
      <label className="converter-check">
        <input
          type="checkbox"
          checked={o.simplified}
          onChange={(e) => set({ simplified: e.target.checked })}
        />
        Allow simplified slide layout
      </label>
      <label>
        Output name template
        <input
          aria-label="Output name template"
          value={o.pattern}
          maxLength={120}
          onChange={(e) => set({ pattern: e.target.value })}
        />
        <span>{'{name}, {index}, {format}'}</span>
      </label>
      <label>
        Batch name prefix
        <input value={o.prefix} maxLength={40} onChange={(e) => set({ prefix: e.target.value })} />
      </label>
      <p>
        Zero dimensions keep the source size, subject to safe pixel limits. Formulas are never
        recalculated. Safe CSV prefixes dangerous text with an apostrophe; disable only when exact
        trusted text is needed. Presentation raster output requires simplified-layout consent.
      </p>
    </fieldset>
  );
}
