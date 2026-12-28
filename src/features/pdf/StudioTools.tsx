import Ribbon from './desk/Ribbon';
import Extras from './desk/Extras';
import './desk/desk.css';
import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { documentUrl } from '../../lib/documentUrl';
import { downloadFile } from '../../lib/storage';
import type { Studio } from './useStudio';
import type { FormValue } from './studioTypes';
import Markup from './Markup';
import Replace from './Replace';
import Signature from './Signature';
import './studio.css';

function Fields({ s }: { s: Studio }) {
  function update(name: string, value: FormValue['value']) {
    s.setValues((prev) => [...prev.filter((f) => f.name !== name), { name, value }]);
  }
  if (!s.fields) return null;
  if (!s.fields.length) return <p>No supported AcroForm fields found.</p>;
  return (
    <>
      <strong>
        {
          s.fields.filter(
            (f) =>
              f.kind !== 'unsupported' &&
              String(s.values.find((v) => v.name === f.name)?.value ?? f.value).trim() &&
              !['false'].includes(
                String(s.values.find((v) => v.name === f.name)?.value ?? f.value),
              ),
          ).length
        }{' '}
        filled · {s.fields.length} fields
      </strong>
      {s.fields.map((f) => {
        const value = s.values.find((v) => v.name === f.name)?.value ?? f.value;
        return (
          <label key={f.name}>
            {f.name}
            {f.kind === 'unsupported' ? (
              ' (unsupported)'
            ) : f.kind === 'checkbox' ? (
              <input
                type="checkbox"
                disabled={f.readOnly}
                checked={Boolean(value)}
                onChange={(e) => update(f.name, e.target.checked)}
              />
            ) : f.kind === 'text' ? (
              <textarea
                disabled={f.readOnly}
                value={String(value)}
                onChange={(e) => update(f.name, e.target.value)}
              />
            ) : (
              <select
                disabled={f.readOnly}
                value={Array.isArray(value) ? (value[0] ?? '') : String(value)}
                onChange={(e) =>
                  update(
                    f.name,
                    f.kind === 'dropdown'
                      ? e.target.value
                        ? [e.target.value]
                        : []
                      : e.target.value,
                  )
                }
              >
                <option value="">Clear selection</option>
                {f.options.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            )}
          </label>
        );
      })}
      <p>Save to update the PDF fields. Read-only and unsupported fields stay unchanged.</p>
    </>
  );
}
function Protect({ s }: { s: Studio }) {
  const [options, change] = useState({
    userPassword: '',
    ownerPassword: '',
    print: true,
    copy: true,
    modify: true,
  });
  const invalid = [options.userPassword, options.ownerPassword].some(
    (value) =>
      new TextEncoder().encode(value).length > 127 || value.includes(String.fromCharCode(0)),
  );
  if (s.locked)
    return (
      <>
        <p>
          Use the entered password to save a separate unprotected copy. Anyone with access to that
          copy can open it.
        </p>
        <button onClick={() => s.copy('unlock')}>Save unlocked copy</button>
      </>
    );
  return (
    <>
      <p>
        AES-256. Use distinct passwords for opening and managing permissions. Keep them safe. Viewer
        restrictions can be ignored by other software.
      </p>
      {(['userPassword', 'ownerPassword'] as const).map((k) => (
        <label key={k}>
          {k === 'userPassword' ? 'Open password' : 'Owner password'}
          <input
            type="password"
            autoComplete="new-password"
            maxLength={100}
            value={options[k]}
            onChange={(e) => change({ ...options, [k]: e.target.value })}
          />
        </label>
      ))}
      {invalid && (
        <p role="alert">Use at most 127 UTF-8 bytes per password without null characters.</p>
      )}
      {(['print', 'copy', 'modify'] as const).map((k) => (
        <label key={k}>
          <input
            type="checkbox"
            checked={options[k]}
            onChange={(e) => change({ ...options, [k]: e.target.checked })}
          />{' '}
          Allow {k}
        </label>
      ))}
      <button
        disabled={
          invalid ||
          !options.userPassword ||
          !options.ownerPassword ||
          options.userPassword === options.ownerPassword
        }
        onClick={() => s.copy('protect', options)}
      >
        Save protected copy
      </button>
    </>
  );
}
function Compression({ s }: { s: Studio }) {
  return (
    <>
      <p>
        Lossless keeps text and fields. Image presets rebuild every page as a JPEG and discard
        selectable text, links and fields. Small uses lower resolution. Some files may grow.
      </p>
      <button onClick={() => s.copy('lossless')}>Lossless</button>
      <button onClick={() => s.copy('balanced')}>Balanced images</button>
      <button onClick={() => s.copy('small')}>Small images</button>
    </>
  );
}
const bytes = (n: number) => n.toLocaleString() + ' bytes';
export default function StudioTools({
  studio: s,
  page,
  size,
  busy,
}: {
  studio: Studio;
  page: number;
  size: number;
  busy: boolean;
}) {
  const tabs = s.locked
    ? ['Security']
    : s.sanitizing
      ? ['Redact']
      : ['Markup', 'Sign', 'Edit', 'Forms', 'Security', 'Compress', 'Redact'];
  const current = s.panel;
  const feedback = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (s.output || s.message || s.progress) feedback.current?.scrollIntoView({ block: 'nearest' });
  }, [s.output, s.message, s.progress]);
  return (
    <section aria-label="PDF Studio tools" className="studio-tools">
      <fieldset disabled={!!s.progress || busy}>
        <Ribbon s={s} home={tabs} />
        {current && (
          <div className="studio-panel">
            <button aria-label="Close tool panel" onClick={() => s.show('')}>
              Close
            </button>
            {![
              'Markup',
              'Sign',
              'Draw',
              'Forms',
              'Redact',
              'Edit',
              'Security',
              'Compress',
            ].includes(current) && <Extras key={current + '-' + page} s={s} />}
            {current === 'Markup' && <Markup studio={s} page={page} redact={false} />}
            {current === 'Sign' && <Signature studio={s} page={page} />}
            {current === 'Draw' && (
              <p>
                Draw a stroke on the page with a finger or pointer. Select Freehand again for
                another stroke.
              </p>
            )}
            {current === 'Forms' && <Fields s={s} />}
            {['Redact', 'Edit', 'Security', 'Compress'].includes(current) &&
              ((s.pending && !s.sanitizing) || s.pageDirty ? (
                <p>Save the current edits first to work from the saved PDF.</p>
              ) : current === 'Edit' ? (
                <Replace key={page} s={s} page={page} />
              ) : current === 'Redact' ? (
                <Markup studio={s} page={page} redact />
              ) : current === 'Security' ? (
                <Protect s={s} />
              ) : (
                <Compression s={s} />
              ))}
          </div>
        )}
      </fieldset>
      <div ref={feedback}>
        {s.progress && (
          <div role="status">
            {s.progress} <progress aria-label="PDF task" />{' '}
            <button onClick={s.cancel}>Cancel task</button>
          </div>
        )}
        {s.message && <div role="alert">{s.message}</div>}
        {s.output && (
          <div role="status">
            Still viewing the source. Saved {s.output.name} · {bytes(size)} → {bytes(s.output.size)}{' '}
            <Link to={documentUrl('pdf', s.output.id)}>Open copy</Link>{' '}
            <button onClick={() => downloadFile(s.output!)}>Download copy</button>
          </div>
        )}
      </div>
    </section>
  );
}
