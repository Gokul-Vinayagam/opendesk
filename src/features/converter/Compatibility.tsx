import { formats } from './types';
import { targets } from './matrix';
export default function Compatibility() {
  return (
    <details className="converter-matrix">
      <summary>Supported conversion matrix and limitations</summary>
      <div className="converter-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Input</th>
              <th>Available output</th>
            </tr>
          </thead>
          <tbody>
            {formats.map((f) => (
              <tr key={f}>
                <th>{f.toUpperCase()}</th>
                <td>
                  {f === 'zip'
                    ? 'Extract files'
                    : targets(f)
                        .map((t) => t.toUpperCase())
                        .join(', ')}
                  {f === 'doc' ? ' — archival only; DOC decoding unsupported' : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Unsupported directions are hidden from destination controls. Same-format conversion can
        apply settings or rebuild structure. ZIP preserves source bytes; it is not a document format
        conversion. JSON spreadsheet input accepts row arrays, flat record arrays or OpenDesk typed
        workbook JSON. TIFF is input-only. Raster → SVG, PDF → editable DOCX, presentation
        interchange and legacy binary DOC are not supported here.
      </p>
    </details>
  );
}
