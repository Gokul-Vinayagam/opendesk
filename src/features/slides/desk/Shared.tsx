import { lazy, useState } from 'react';
import { useDesk } from './context';
import { item } from '../model';
import { Art } from '../../writer/desk/Graphics';
import { DrawPad } from '../../writer/desk/Drawing';
import { Composition } from '../../writer/desk/Assist';
import { Speech, Translation } from '../../writer/desk/Reading';
import { importFiles, downloadFile, getFile } from '../../../lib/storage';
import { Link } from 'react-router-dom';
const MathImage = lazy(() =>
  import('../../writer/desk/Equation').then((m) => ({ default: m.MathImage })),
);
const Recorder = lazy(() =>
  import('../../pdf/desk/Utilities').then((m) => ({ default: m.Recorder })),
);
export function Shared() {
  const { panel, s, o, d, change, insert, task } = useDesk();
  const [message, report] = useState(''),
    [url, set] = useState('');
  const work = async (fn: () => Promise<void>) => task(fn);
  const picture = (src: string, alt = panel) =>
    void work(async () => {
      const pic = new Image();
      pic.src = src;
      await pic.decode();
      const k = Math.min(1060 / pic.naturalWidth, 540 / pic.naturalHeight, 1);
      const width = Math.max(10, pic.naturalWidth * k),
        height = Math.max(10, pic.naturalHeight * k);
      insert({
        ...item('image'),
        src,
        text: alt,
        width,
        height,
        x: (1280 - width) / 2,
        y: (720 - height) / 2,
      });
    });
  const text =
    o?.text || s.items.map((a) => a.text || a.rows?.map((r) => r.join(' ')).join('\n')).join('\n');
  const add = (value: string) =>
    insert({ ...item(), text: value, width: 1050, height: 440, fontSize: 30, transparent: true });
  if (panel === 'Screen recorder') return <Recorder />;
  if (panel === 'Equation') return <MathImage insert={picture} work={work} />;
  if (panel === 'Draw')
    return <DrawPad panel={panel} insert={picture} report={report} work={work} />;
  if (panel === 'Local writing') return <Composition initial={text} insert={add} work={work} />;
  if (panel === 'Read aloud')
    return (
      <>
        <Speech text={text} say={report} work={work} />
        <p role="status">{message}</p>
      </>
    );
  if (panel === 'Parallel translation') return <Translation text={text} work={work} insert={add} />;
  if (panel === 'Attachments')
    return (
      <>
        <p>Files stay in All files on this device. Links are stored only in the native project.</p>
        <label>
          Attach a local file
          <input
            type="file"
            onChange={(v) => {
              const f = v.target.files?.[0];
              if (f)
                void work(async () => {
                  if (f.size > 30000000) throw Error('Choose a file up to 30 MB.');
                  const [stored] = await importFiles([f]);
                  change((d) => ({
                    ...d,
                    attachments: [...(d.attachments ?? []), { id: stored.id, name: f.name }],
                  }));
                });
            }}
          />
        </label>
        {d.attachments?.map((f) => (
          <div key={f.id} className="sd-line">
            <button
              onClick={() =>
                void work(async () => {
                  const file = await getFile(f.id);
                  if (!file || file.name !== f.name) throw Error('File missing on this device.');
                  downloadFile(file);
                })
              }
            >
              Download {f.name}
            </button>
            <button
              onClick={() =>
                change((d) => ({ ...d, attachments: d.attachments?.filter((a) => a.id !== f.id) }))
              }
            >
              Detach
            </button>
          </div>
        ))}
      </>
    );
  if (panel.startsWith('Screenshot'))
    return (
      <>
        <p>Choose a screen or window to capture one frame locally.</p>
        <button
          onClick={() =>
            void work(async () => {
              const { capture } = await import('../../writer/desk/capture');
              const canvas = await capture();
              if (panel === 'Screenshot') {
                picture(canvas.toDataURL());
                return;
              }
              const blob = await new Promise<Blob>((resolve, reject) =>
                canvas.toBlob((v) => (v ? resolve(v) : reject(Error('No picture captured.')))),
              );
              const [file] = await importFiles([
                new File([blob], 'capture.png', { type: 'image/png' }),
              ]);
              set('/ocr/?source=' + file.id);
            })
          }
        >
          Choose screen
        </button>
        {url && <Link to={url}>Open image in OCR</Link>}
      </>
    );
  return (
    <Art panel={panel} insert={picture} initial={panel === 'Display text' ? (o?.text ?? '') : ''} />
  );
}
