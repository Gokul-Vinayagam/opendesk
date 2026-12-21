import { textLabel, amount, notes } from './labels';
import { useState } from 'react';
import { workerRequest } from '../../converter/worker';
import type { Studio } from '../useStudio';
import {
  defaults,
  range,
  fileActions,
  needsText,
  kinds,
  box,
  single,
  allPages,
  type Action,
  type Request,
} from './types';
export default function CopyPanel({ s, action: a }: { s: Studio; action: Action }) {
  const { page, checked } = s.reader;
  const count = s.pdf!.numPages;
  const choices = kinds[a];
  const [r, set] = useState<Request>({
    ...defaults(a, page),
    kind: a === 'Create field' ? s.reader.fieldType : (choices?.[0] ?? ''),
    ...(a === 'Insert table' ? { w: 75, h: 30 } : {}),
    ...(a === 'Table of contents' ? { text: '' } : {}),
  });
  const batch = allPages.includes(a);
  const [pages, choose] = useState(
    batch
      ? '1-' + count
      : checked.size
        ? [...checked].map((n) => n + 1).join(',')
        : [
              'Page numbers',
              'Bates numbering',
              'Header and footer',
              'Background',
              'Watermark',
              'Delete watermark',
            ].includes(a)
          ? '1-' + count
          : String(page + 1),
  );
  const file = fileActions.includes(a),
    sign = a === 'Sign with certificate';
  function submit() {
    try {
      const req = { ...r, pages: single.includes(a) ? [page] : range(pages, count) };
      if (r.file && r.file.size > 30000000) throw Error('Use a file under 30 MB.');
      if (s.blob.size > 100000000) throw Error('Split the PDF into smaller files first.');
      s.produce(a.toLowerCase().replaceAll(' ', '-'), async (signal, progress) =>
        workerRequest<ArrayBuffer>(
          () => new Worker(new URL('./desk.worker.ts', import.meta.url), { type: 'module' }),
          { input: await s.blob.arrayBuffer(), request: req },
          signal,
          progress,
        ),
      );
    } catch (e) {
      s.report(e instanceof Error ? e.message : 'Check your entries.');
    }
  }
  return (
    <>
      <strong>{a}</strong>
      {single.includes(a) ? (
        <small>Page {page + 1}</small>
      ) : (
        !batch && (
          <label>
            Pages
            <input value={pages} onChange={(e) => choose(e.target.value)} placeholder="1-3,5" />
          </label>
        )
      )}
      {choices && (
        <label>
          Type
          <select value={r.kind} onChange={(e) => set({ ...r, kind: e.target.value })}>
            {choices.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      )}
      {textLabel[a] && (
        <label>
          {textLabel[a]}
          {a === 'Insert table' || a === 'Table of contents' ? (
            <textarea
              value={r.text}
              onChange={(e) => set({ ...r, text: e.target.value })}
              maxLength={12000}
            />
          ) : (
            <input
              maxLength={a === 'Link' ? 1024 : 90}
              value={r.text}
              onChange={(e) => set({ ...r, text: e.target.value })}
            />
          )}
        </label>
      )}
      {(a === 'Header and footer' || ['Dropdown', 'Radio'].includes(r.kind)) && (
        <label>
          {a === 'Header and footer' ? 'Footer' : 'Choices, comma-separated'}
          <input
            maxLength={180}
            value={r.value}
            onChange={(e) => set({ ...r, value: e.target.value })}
          />
        </label>
      )}
      {amount[a] && (
        <label>
          {amount[a]}
          <input
            type="number"
            min={1}
            max={999999}
            value={r.amount}
            onChange={(e) => set({ ...r, amount: e.target.valueAsNumber })}
          />
        </label>
      )}
      {['Watermark', 'Background', 'Page numbers', 'Bates numbering', 'Header and footer'].includes(
        a,
      ) && (
        <label>
          Color
          <input
            type="color"
            value={r.color}
            onChange={(e) => set({ ...r, color: e.target.value })}
          />
        </label>
      )}
      {box.includes(a) &&
        (['x', 'y', 'w', 'h'] as const).map((k) => (
          <label key={k}>
            {{ x: 'Left', y: 'Top', w: 'Width', h: 'Height' }[k]} %
            <input
              type="number"
              min={0}
              max={100}
              value={r[k]}
              onChange={(e) => set({ ...r, [k]: e.target.valueAsNumber })}
            />
          </label>
        ))}
      {(file || sign) && (
        <label>
          {sign
            ? 'Certificate (.cer or .pem)'
            : 'Choose ' +
              (a === 'Attachment' ? 'file' : a === 'Audio' || a === 'Video' ? a : 'PDF')}
          <input
            type="file"
            accept={
              sign
                ? '.cer,.crt,.pem,.der'
                : a === 'Audio'
                  ? 'audio/*'
                  : a === 'Video'
                    ? 'video/*'
                    : a === 'Attachment'
                      ? undefined
                      : '.pdf'
            }
            onChange={(e) => set({ ...r, file: e.target.files?.[0] })}
          />
        </label>
      )}
      {sign && (
        <label>
          Private key (PKCS#8)
          <input
            type="file"
            accept=".pem,.der,.key,.pk8"
            onChange={(e) => set({ ...r, keyFile: e.target.files?.[0] })}
          />
        </label>
      )}
      {notes[a] && <p>{notes[a]}</p>}
      {['Attachment', 'Video', 'Audio'].includes(a) && (
        <p>Embeds a downloadable attachment. Media does not play inside the page.</p>
      )}
      {[
        'Extract pages',
        'Combine pages',
        'Collage',
        'Reverse pages',
        'Delete range',
        'Replace page',
        'Import page',
      ].includes(a) && (
        <p>
          Rebuilt pages may lose navigation, links, comments and bookmarks. Removed pages may remain
          in file data. Use Redact for sensitive information.
        </p>
      )}
      <button
        className="studio-primary"
        disabled={
          (needsText.includes(a) && !r.text.trim()) ||
          (file && !r.file) ||
          (sign && (!r.keyFile || !r.file)) ||
          !!(amount[a] && (!Number.isSafeInteger(r.amount) || r.amount < 1)) ||
          (box.includes(a) && ![r.x, r.y, r.w, r.h].every(Number.isFinite))
        }
        onClick={submit}
      >
        {sign ? 'Sign and save copy' : 'Apply to a copy'}
      </button>
    </>
  );
}
