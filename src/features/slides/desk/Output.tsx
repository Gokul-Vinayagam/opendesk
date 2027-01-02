import { pictureFrame } from '../pptxFrame';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { exportImage, exportPresentation } from '../exports';
import { importFiles } from '../../../lib/storage';
import { useDesk } from './context';
import { item, slide } from '../model';
import { pack } from '../../converter/archive';
const mime = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
export function Output() {
  const { d, s, panel, task, busy, saveOutput, exportHost, say } = useDesk();
  const [url, set] = useState(''),
    [file, prepare] = useState<File>();
  const single = panel === 'Image to text',
    pictures = panel === 'Picture deck',
    all = panel === 'Export pictures',
    share = panel === 'Share';
  const [hidden, toggle] = useState(false);
  const pages = d.slides.filter((a) => !a.hidden || hidden);
  async function make(signal: AbortSignal) {
    const host = exportHost.current!;
    if (all || pictures) {
      const picture = pictureFrame(d);
      let bytes = 0;
      const files: { name: string; data: Uint8Array }[] = [],
        slides = [];
      if (pages.length === 0) throw Error('No visible slides.');
      for (const [i, v] of pages.entries()) {
        say('Rendering slide ' + (i + 1) + ' of ' + pages.length);
        const blob = await exportImage(host, d, v, signal);
        bytes += blob.size;
        if (bytes > 20_000_000)
          throw Error('Rendered images exceed 20 MB. Export a smaller selection.');
        if (all)
          files.push({
            name: 'slide-' + String(i + 1).padStart(3, '0') + '.png',
            data: new Uint8Array(await blob.arrayBuffer()),
          });
        else {
          const src = await new Promise<string>((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result));
            r.onerror = reject;
            r.readAsDataURL(blob);
          });
          slides.push({
            ...slide(),
            name: v.name,
            items: [{ ...item('image'), src, ...picture.box, text: v.name }],
          });
        }
      }
      signal.throwIfAborted();
      if (all) {
        await saveOutput(
          new Blob([pack(files).buffer as ArrayBuffer], { type: 'application/zip' }),
          d.name + ' slides.zip',
        );
        return;
      }
      const buffer = await exportPresentation(
        { ...d, ...picture.size, master: [], shows: undefined, slides },
        signal,
      );
      await saveOutput(new Blob([buffer], { type: mime }), d.name + ' pictures.pptx');
      return;
    }
    const output = single
      ? new File([await exportImage(host, d, s, signal)], 'slide.png', { type: 'image/png' })
      : new File([await exportPresentation(d, signal)], d.name + '.pptx', { type: mime });
    signal.throwIfAborted();
    if (share) {
      prepare(output);
      return;
    }
    const [saved] = await importFiles([output]);
    set((single ? '/ocr/' : '/convert/') + '?source=' + saved.id);
  }
  return (
    <>
      <p>
        {all
          ? 'Download slides as separate PNG files in a ZIP.'
          : pictures
            ? 'Build a static PPTX with one picture per slide. Notes, links, animations and media playback are omitted.'
            : single
              ? 'Open a picture of this slide in OCR Studio.'
              : share
                ? 'Make a PPTX copy including notes and hidden slides. Share it only with intended recipients.'
                : 'Save a separate PPTX and open Converter.'}
      </p>
      {(all || pictures) && (
        <label>
          <input type="checkbox" checked={hidden} onChange={(e) => toggle(e.target.checked)} />
          Include hidden slides
        </label>
      )}
      <button disabled={busy} onClick={() => void task(make)}>
        {share
          ? 'Prepare PPTX'
          : pictures
            ? 'Create picture PPTX'
            : all
              ? 'Download PNG archive'
              : 'Prepare copy'}
      </button>
      {file && (
        <>
          <button onClick={() => void task(() => saveOutput(file, file.name))}>
            Download copy
          </button>
          {navigator.canShare?.({ files: [file] }) && (
            <button onClick={() => void task(() => navigator.share({ files: [file] }))}>
              Share this file
            </button>
          )}
        </>
      )}
      {url && <Link to={url}>{single ? 'Open in OCR' : 'Open in Converter'}</Link>}
    </>
  );
}
