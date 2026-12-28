import { useEffect, useRef, useState } from 'react';
import { getDocument } from '../../../lib/pdfRenderer';
import type { Studio } from '../useStudio';
import { workerRequest } from '../../converter/worker';
import { download, renderPage } from './convert';

export function Recorder() {
  const ref = useRef<MediaRecorder>();
  const [running, set] = useState(false),
    [note, report] = useState('');
  useEffect(
    () => () => {
      const m = ref.current;
      if (m) {
        m.onstop = null;
        m.stream.getTracks().forEach((t) => t.stop());
      }
    },
    [],
  );
  async function record() {
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const m = new MediaRecorder(stream);
      ref.current = m;
      const chunks: Blob[] = [];
      let size = 0;
      m.ondataavailable = (e) => {
        size += e.data.size;
        chunks.push(e.data);
        if (size >= 96000000 && m.state === 'recording') m.stop();
      };
      m.onstop = () => {
        m.stream.getTracks().forEach((t) => t.stop());
        if (chunks.length)
          download(
            new Blob(chunks, { type: m.mimeType }),
            'recording.' + (m.mimeType.includes('mp4') ? 'mp4' : 'webm'),
          );
        set(false);
        report('Recording stopped.');
      };
      m.start(1000);
      set(true);
      report('Recording video only. Closing this tool discards the recording.');
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      report('Screen recording is unavailable or was cancelled.');
    }
  }
  return (
    <>
      <button onClick={() => (running ? ref.current?.stop() : void record())}>
        {running ? 'Stop and download' : 'Choose screen to record'}
      </button>
      <small>
        {note || 'Choose only the window you want to capture. Stops at approximately 96 MB.'}
      </small>
    </>
  );
}
export function Batch({ s }: { s: Studio }) {
  const rename = s.panel === 'Batch rename',
    single = s.panel === 'Print';
  const [files, choose] = useState<File[]>([]),
    [prefix, set] = useState('Document');
  const print = async (signal: AbortSignal) => {
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;left:-5000px;top:0;width:900px;height:1000px;border:0';
    frame.title = 'Printable pages';
    document.body.append(frame);
    let count = 0,
      total = 0;
    const bad = () => {
      frame.remove();
    };
    try {
      const doc = frame.contentDocument!;
      const style = doc.createElement('style');
      style.textContent =
        '@page{margin:0}body{margin:0}img{display:block;width:100%;height:100vh;object-fit:contain;break-after:page}img:last-child{break-after:auto}';
      doc.head.append(style);
      async function render(pdf: NonNullable<Studio['pdf']>) {
        for (let i = 1; i <= pdf.numPages; i++) {
          signal.throwIfAborted();
          s.status('Preparing print page ' + ++count);
          if (count > 100) throw Error('PDF: Limit printing to 100 pages per batch.');
          const canvas = await renderPage(await pdf.getPage(i), signal, 1.5);
          const image = doc.createElement('img');
          image.src = canvas.toDataURL('image/jpeg', 0.95);
          canvas.width = 0;
          total += image.src.length;
          if (total > 80000000) throw Error('PDF: Print fewer pages at once.');
          doc.body.append(image);
          await image.decode();
        }
      }
      if (single) await render(s.pdf!);
      else
        for (const file of files) {
          const task = getDocument({ data: await file.arrayBuffer() });
          try {
            await render(await task.promise);
          } finally {
            await task.destroy();
          }
        }
      signal.throwIfAborted();
      frame.contentWindow!.onafterprint = () => setTimeout(bad, 100);
      frame.contentWindow!.print();
      setTimeout(bad, 120000);
    } catch (e) {
      bad();
      throw e;
    }
  };
  return (
    <>
      {!single && (
        <label>
          PDF files
          <input
            type="file"
            accept=".pdf"
            multiple
            onChange={(e) => choose(Array.from(e.target.files ?? []))}
          />
        </label>
      )}
      {rename ? (
        <label>
          Filename prefix
          <input maxLength={65} value={prefix} onChange={(e) => set(e.target.value)} />
        </label>
      ) : (
        <small>Print rendered page images. Up to 100 saved pages per print job.</small>
      )}
      <button
        disabled={
          (!single && !files.length) || (rename && !/^[-\p{L}\p{N}_ ]+$/u.test(prefix.trim()))
        }
        onClick={() =>
          void s.run(async (signal) => {
            if (files.reduce((n, f) => n + f.size, 0) > 80000000 || files.length > 150)
              throw Error('PDF: Choose up to 150 files under 80 MB combined.');
            if (!rename) return print(signal);
            const parts = [];
            for (const [i, f] of files.entries()) {
              signal.throwIfAborted();
              if (!/\.pdf$/i.test(f.name) || !(await f.slice(0, 1024).text()).includes('%PDF-'))
                throw Error('PDF: Choose PDF files only.');
              parts.push({
                name: prefix.trim() + '-' + String(i + 1).padStart(3, '0') + '.pdf',
                data: new Uint8Array(await f.arrayBuffer()),
              });
            }
            const bytes = await workerRequest<Uint8Array<ArrayBuffer>>(
              () =>
                new Worker(new URL('../../converter/archive.worker.ts', import.meta.url), {
                  type: 'module',
                }),
              { mode: 'pack', files: parts },
              signal,
              s.status,
            );
            download(new Blob([bytes], { type: 'application/zip' }), 'renamed.zip');
          })
        }
      >
        {rename ? 'Download renamed ZIP' : 'Open print dialog'}
      </button>
    </>
  );
}
