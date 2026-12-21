import References from './References';
import { Reading } from './Reading';
import { useState } from 'react';
import Photos from './Photos';
import type { Studio } from '../useStudio';
import { actions, range, type Action } from './types';
import CopyPanel from './CopyPanel';
import { convert, conversions } from './convert';
import { viewCommands } from './viewCommands';
import Review from './Review';
import { Visuals } from './Visuals';
import Inspect from './Inspect';
import { Batch, Recorder } from './Utilities';
const captions: Record<string, string> = {
  'PDF to Word': 'Text paragraphs in reading order. Pictures and original formatting are omitted.',
  'PDF to Excel':
    'Text rows grouped by coordinates, one sheet per page. Review dates, columns and numbers before use.',
  'Extract table':
    'Infers columns from horizontal gaps in selectable text. Review the resulting XLSX. Scanned pages require OCR.',
  'PDF to PPT': 'One full-page picture per slide. Text will not be editable.',
  'PDF to image': 'Downloads PNG or a ZIP of page images.',
};
export default function Extras({ s }: { s: Studio }) {
  const p = s.panel,
    r = s.reader;
  const [pages, choose] = useState(
    r.checked.size ? [...r.checked].map((i) => i + 1).join(',') : '1-' + s.pdf!.numPages,
  );
  const [angle, adjust] = useState(1);
  if (p === 'View')
    return (
      <>
        {viewCommands(s)
          .slice(2)
          .map(([title, Icon, fn, active]) => (
            <button key={title} onClick={fn} aria-pressed={active}>
              <Icon size={16} />
              {title}
            </button>
          ))}
      </>
    );
  if (p === 'Auto scroll')
    return (
      <>
        <label>
          Auto scroll · {r.speed * 20} pixels/sec
          <input
            type="range"
            min={0}
            max={10}
            value={r.speed}
            onChange={(e) => r.setSpeed(Number(e.target.value))}
          />
        </label>
        <button onClick={() => r.setSpeed(r.speed ? 0 : 2)}>{r.speed ? 'Stop' : 'Start'}</button>
      </>
    );
  if (s.locked) return <p>Use Security to open an unlocked copy first.</p>;
  if (
    ['Highlight text', 'Manage comments', 'Import comments', 'Export comments', 'Callout'].includes(
      p,
    )
  )
    return <Review s={s} />;
  if (p === 'Clear fields')
    return (
      <>
        <p>Clear all editable fields. Save a copy to keep the original.</p>
        {!s.fields ? (
          <button onClick={s.inspect}>Read fields</button>
        ) : (
          <button
            disabled={!s.fields.length}
            onClick={() => {
              s.setValues(
                s
                  .fields!.filter((f) => !f.readOnly && f.kind !== 'unsupported')
                  .map((f) => ({
                    name: f.name,
                    value: f.kind === 'checkbox' ? false : f.kind === 'dropdown' ? [] : '',
                  })),
              );
              s.show('Forms');
            }}
          >
            Clear editable fields
          </button>
        )}
      </>
    );
  if (p === 'Screen recorder') return <Recorder />;
  if (s.pending || s.pageDirty)
    return <p>Save your edits before using this tool on the saved file.</p>;
  if (p === 'Cross-references') return <References s={s} />;
  if (p === 'Photo to PDF') return <Photos s={s} />;
  if (actions.includes(p as Action)) return <CopyPanel s={s} action={p as Action} />;
  if (['Compare', 'Measure', 'Extract image', 'Snip and pin'].includes(p)) return <Visuals s={s} />;
  if (['Read aloud', 'Proofread', 'Translate'].includes(p)) return <Reading s={s} />;
  if (['Batch print', 'Batch rename', 'Print'].includes(p)) return <Batch s={s} />;
  if (p === 'Request signatures')
    return (
      <>
        <p>
          Prepare a local request for manual handoff. Send the PDF separately. No delivery or
          identity tracking.
        </p>
        <a
          href={
            'mailto:?subject=' +
            encodeURIComponent('Please sign ' + s.fileName) +
            '&body=' +
            encodeURIComponent(
              'Please review ' + s.fileName + ', sign it and return a copy. Thank you.',
            )
          }
        >
          Draft email in mail app
        </a>
      </>
    );
  if (conversions.includes(p)) {
    const raster = [
      'To scanned PDF',
      'Remove hidden data',
      'Smart enhance',
      'Straighten pages',
    ].includes(p);
    return (
      <>
        <strong>{p}</strong>
        <p>
          {raster
            ? 'Rebuilds all pages as images. Original metadata, attachments, text and fields are discarded. Visible information stays. Review the result before sharing.'
            : (captions[p] ?? 'Exports selectable text only. Scans require OCR.')}
        </p>
        {p === 'Straighten pages' && (
          <label>
            Rotation in degrees
            <input
              type="number"
              min={-15}
              max={15}
              step=".1"
              value={angle}
              onChange={(e) => adjust(Number(e.target.value))}
            />
          </label>
        )}
        {!raster && (
          <label>
            Page range
            <input value={pages} onChange={(e) => choose(e.target.value)} />
          </label>
        )}
        <button
          disabled={p === 'Straighten pages' && (!angle || Math.abs(angle) > 15)}
          onClick={() => {
            try {
              convert(s, p, raster ? [] : range(pages, s.pdf!.numPages), angle);
            } catch {
              s.report('Choose a valid range, such as 1-3,5.');
            }
          }}
        >
          {raster ? 'Create image-only copy' : 'Save and download'}
        </button>
      </>
    );
  }
  return <Inspect s={s} />;
}
