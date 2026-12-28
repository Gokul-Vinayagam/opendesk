import { useState, lazy } from 'react';
import { Link } from 'react-router-dom';
import { useStudio } from './studio';
import { importFiles, downloadFile, getFile } from '../../../lib/storage';
import { printHtml, sheetPdf } from '../printing';
import { sheetTask } from '../client';
import type { Output as Result } from '../../converter/types';
import { zipSync, strToU8 } from 'fflate';
import { rangeOf } from '../model';
const Recorder = lazy(() =>
  import('../../pdf/desk/Utilities').then((m) => ({ default: m.Recorder })),
);
export default function Output() {
  const { panel, s, b, e, r, change } = useStudio();
  const [message, say] = useState(''),
    [url, set] = useState(''),
    [file, prepare] = useState<File>();
  const share = panel === 'Share workbook',
    ocr = panel === 'Image to text',
    convert = panel === 'Output conversion';
  async function save(f: File) {
    const [stored] = await importFiles([f]);
    if (convert || ocr || panel === 'Screen grab & OCR') {
      set((convert ? '/convert/' : '/ocr/') + '?source=' + stored.id);
      return;
    }
    downloadFile(stored);
    say(f.name + ' saved in All files · ' + f.size.toLocaleString() + ' bytes');
  }
  async function run(signal: AbortSignal) {
    if (panel === 'Export picture') {
      const { s: first, e: last } = rangeOf(r);
      if (last.r - first.r > 99 || last.c - first.c > 19)
        throw Error('Select up to 100 rows and 20 columns.');
      const el = document.createElement('div');
      el.style.cssText =
        'position:absolute;left:-20000px;top:0;padding:16px;background:white;color:#183428;width:' +
        Math.max(320, (last.c - first.c + 1) * 155) +
        'px';
      el.innerHTML = printHtml({ ...s, printArea: r }, e.values);
      document.body.append(el);
      try {
        await Promise.all([...el.querySelectorAll('img')].map((x) => x.decode()));
        if (el.offsetHeight > 8000 || el.offsetHeight * el.offsetWidth > 10000000)
          throw Error('Select a smaller area.');
        const canvas = await (
          await import('html2canvas')
        ).default(el, { scale: 1, logging: false });
        const blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob((b) => (b ? resolve(b) : reject(Error('Image rendering failed.')))),
        );
        signal.throwIfAborted();
        await save(new File([blob], s.name + '.png', { type: 'image/png' }));
      } finally {
        el.remove();
      }
      return;
    }
    if (panel === 'Screen grab & OCR') {
      const canvas = await (await import('../../writer/desk/capture')).capture();
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((x) => (x ? resolve(x) : reject(Error('No capture.')))),
      );
      await save(new File([blob], 'capture.png', { type: 'image/png' }));
      return;
    }
    if (panel === 'Compress file') {
      const data = strToU8(JSON.stringify(b));
      const compressed = zipSync({ 'workbook.opensheet': data }, { level: 9 });
      await save(
        new File([compressed.buffer as ArrayBuffer], b.name + '.zip', { type: 'application/zip' }),
      );
      say(
        data.length.toLocaleString() +
          ' bytes original · ' +
          compressed.length.toLocaleString() +
          ' bytes zipped. Unzip to reopen workbook.',
      );
      return;
    }
    if (panel === 'Export PDF') {
      const { blob } = await sheetPdf(b, s, e.values, signal, say);
      await save(new File([blob], b.name + '-' + s.name + '.pdf', { type: 'application/pdf' }));
      return;
    }
    const [out] = await sheetTask<Result[]>({ mode: 'export', book: b, format: 'xlsx' }, signal);
    const xlsx = new File([out.blob], out.name, { type: out.blob.type });
    if (share) prepare(xlsx);
    else await save(xlsx);
  }
  if (panel === 'Screen recorder')
    return typeof navigator.mediaDevices?.getDisplayMedia === 'function' &&
      typeof MediaRecorder !== 'undefined' ? (
      <Recorder />
    ) : (
      <p>Screen recording requires a browser that supports screen capture and MediaRecorder.</p>
    );
  if (panel === 'Attachments')
    return (
      <>
        <p>
          Attached files stay in All files on this device. Only the local reference is stored in the
          native workbook.
        </p>
        <label>
          Attach document
          <input
            type="file"
            disabled={s.protected}
            onChange={(ev) => {
              const f = ev.target.files?.[0];
              if (f)
                e.run(async () => {
                  if (f.size > 30000000) throw Error('Choose a file up to 30 MB.');
                  const [stored] = await importFiles([f]);
                  change((t) => ({
                    ...t,
                    attachments: [...(t.attachments ?? []), { id: stored.id, name: f.name }],
                  }));
                });
            }}
          />
        </label>
        {s.attachments?.map((f) => (
          <div key={f.id} className="sh-cloud">
            <button
              onClick={() =>
                e.run(async () => {
                  const item = await getFile(f.id);
                  if (!item || item.name !== f.name)
                    throw Error('Attachment missing on this device.');
                  downloadFile(item);
                })
              }
            >
              Download {f.name}
            </button>
            <button
              onClick={() =>
                change((t) => ({ ...t, attachments: t.attachments?.filter((a) => a.id !== f.id) }))
              }
            >
              Detach
            </button>
          </div>
        ))}
      </>
    );
  return (
    <>
      <p>
        {share
          ? 'Prepare an Excel copy, then download it or use your device share menu.'
          : convert
            ? 'Prepare an XLSX copy to open in Converter.'
            : panel === 'Export picture'
              ? 'Export selected cells as a PNG image.'
              : panel === 'Export PDF'
                ? 'Export the current print area as a PDF.'
                : panel === 'Compress file'
                  ? 'Compress the native workbook as a ZIP archive.'
                  : 'Choose an image or capture to open in OCR Studio.'}
      </p>
      {ocr ? (
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(ev) => {
            const f = ev.target.files?.[0];
            if (f) e.run(() => save(f));
          }}
        />
      ) : panel === 'Screen grab & OCR' && !navigator.mediaDevices?.getDisplayMedia ? (
        <p>Screen capture is unavailable here. Use Image to text with a saved screenshot.</p>
      ) : (
        <button onClick={() => e.run(run)} disabled={e.calculating || e.stale}>
          {share || convert
            ? 'Prepare XLSX'
            : panel === 'Screen grab & OCR'
              ? 'Choose screen'
              : panel}
        </button>
      )}
      {url && <Link to={url}>{convert ? 'Open in Converter' : 'Open in OCR'}</Link>}
      {message && <p role="status">{message}</p>}
      {file && (
        <>
          <button onClick={() => e.run(() => save(file))}>Download prepared copy</button>
          {navigator.canShare?.({ files: [file] }) && (
            <button onClick={() => e.run(() => navigator.share({ files: [file] }))}>
              Share prepared copy
            </button>
          )}
        </>
      )}
    </>
  );
}
