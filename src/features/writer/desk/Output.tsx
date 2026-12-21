import { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { usePicture } from './picture';
import { useTools } from './context';
import { exportDocx } from '../export';
import { exportHtml } from '../exportHtml';
import { renderCancelable } from '../pdfExport';
import { importFiles, getFile } from '../../../lib/storage';
import { download } from '../../pdf/desk/convert';
import { saveDeck } from '../../slides/model';
import { presentation } from './slides';
import { pack } from '../../converter/archive';
async function capture() {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
  try {
    const v = document.createElement('video');
    v.muted = true;
    v.srcObject = stream;
    await v.play();
    const c = document.createElement('canvas');
    const scale = Math.min(1, 2400 / Math.max(v.videoWidth, v.videoHeight));
    c.width = v.videoWidth * scale;
    c.height = v.videoHeight * scale;
    c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
    return c;
  } finally {
    stream.getTracks().forEach((t) => t.stop());
  }
}
export function Output() {
  const insert = usePicture();
  const { e, panel, work, doc, say, busy } = useTools();
  const [link, show] = useState('');
  const controller = useRef<AbortController>();
  useEffect(() => () => controller.current?.abort(), []);
  async function generate() {
    const job = new AbortController();
    controller.current = job;
    if (panel === 'Generate slides') {
      const d = presentation(doc);
      await saveDeck(d);
      show('/slides/?id=' + d.id);
      return;
    }
    if (panel === 'Screenshot' || panel === 'Screenshot OCR') {
      const c = await capture();
      if (panel === 'Screenshot') {
        insert(c.toDataURL(), 'Screenshot');
        return;
      }
      const blob = await new Promise<Blob>((resolve, reject) =>
        c.toBlob((b) => (b ? resolve(b) : reject(Error('Capture failed.')))),
      );
      const [source] = await importFiles([new File([blob], 'capture.png', { type: 'image/png' })]);
      show('/ocr/?source=' + source.id);
      return;
    }
    if (panel === 'Export images') {
      const { preview } = await renderCancelable(doc, exportHtml(e), job.signal, say);
      const files = await Promise.all(
        preview.pages.map(async (b, i) => ({
          name: 'page-' + (i + 1) + (b.type === 'image/png' ? '.png' : '.jpg'),
          data: new Uint8Array(await b.arrayBuffer()),
        })),
      );
      if (files.length === 1) download(preview.pages[0], files[0].name);
      else download(new Blob([pack(files).slice()], { type: 'application/zip' }), 'pages.zip');
      say('Page images exported.');
      return;
    }
    const blob = await exportDocx(doc, job.signal);
    const file = new File([blob], doc.name + '.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    if (panel === 'Share') {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else download(blob, file.name);
      return;
    }
    const [source] = await importFiles([file]);
    show('/convert/?source=' + source.id);
  }
  const text: Record<string, string> = {
    'Generate slides':
      'Build an editable text deck from headings and paragraphs. Review wrapping and add any images or tables in Slides.',
    'Export images': 'Download rendered pages. Multiple pages are grouped in a ZIP.',
    Screenshot: 'Choose a window or screen. One frame is inserted as an image.',
    'Screenshot OCR': 'Save one frame locally and open it in OCR Studio.',
    Share:
      'Prepare a DOCX copy for the system share menu. If file sharing is unavailable, download it instead.',
    Conversion: 'Create a separate DOCX file and open Converter.',
  };
  return (
    <>
      <p>{text[panel]}</p>
      <button disabled={busy} onClick={() => void work(generate)}>
        {panel === 'Generate slides'
          ? 'Create presentation'
          : panel === 'Export images'
            ? 'Download images'
            : panel === 'Share'
              ? 'Share copy'
              : 'Continue'}
      </button>
      {busy && ['Conversion', 'Export images'].includes(panel) && (
        <button onClick={() => controller.current?.abort()}>Cancel</button>
      )}
      {link && (
        <Link to={link}>
          {link.includes('slides')
            ? 'Open presentation'
            : link.includes('ocr')
              ? 'Open capture in OCR'
              : 'Open Converter'}
        </Link>
      )}
    </>
  );
}
export function Attachments() {
  const { work, doc, state } = useTools();
  const files = doc.attachments ?? [];
  return (
    <>
      <p>
        Attachments stay with this local Writer document. Download or share them separately from
        exported documents.
      </p>
      <label>
        Attach file
        <input
          type="file"
          onChange={(v) => {
            const f = v.target.files?.[0];
            if (!f) return;
            void work(async () => {
              if (f.size > 10000000 || files.length >= 20)
                throw Error('Use a file up to 10 MB and up to 20 attachments.');
              const [saved] = await importFiles([f]);
              state.change((d) => ({
                ...d,
                attachments: [...(d.attachments ?? []), { id: saved.id, name: f.name }],
              }));
            });
          }}
        />
      </label>
      {files.map((f) => (
        <div key={f.id} className="wd-row">
          <button
            onClick={() =>
              void work(async () => {
                const saved = await getFile(f.id);
                if (!saved) throw Error('File removed from All files.');
                download(saved.blob, saved.name);
              })
            }
          >
            Download {f.name}
          </button>
          <button
            onClick={() =>
              state.change((d) => ({ ...d, attachments: files.filter((row) => row.id !== f.id) }))
            }
          >
            Detach
          </button>
        </div>
      ))}
    </>
  );
}
