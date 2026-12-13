import { useRef, useState, type PointerEvent } from 'react';
import { getSetting, putSetting } from '../../lib/storage';
import type { Studio } from './useStudio';

async function picture(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 12_000_000)
    throw Error('Choose a PNG, JPEG or WebP under 12 MB.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 1800 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error();
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL();
  } finally {
    URL.revokeObjectURL(url);
  }
}
export function ImageInput({
  label,
  onImage,
  report,
}: {
  label: string;
  onImage: (url: string) => void;
  report: (message: string) => void;
}) {
  return (
    <label>
      {label}
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file)
            void picture(file)
              .then(onImage)
              .catch(() => report('Choose a readable PNG, JPEG or WebP under 12 MB.'));
        }}
      />
    </label>
  );
}
export default function Signature({ studio: s, page }: { studio: Studio; page: number }) {
  const pad = useRef<HTMLCanvasElement>(null);
  const [typed, type] = useState('');
  const [drawn, draw] = useState(false);
  const [remember, save] = useState(false);
  function place(image: string) {
    if (remember)
      void putSetting('pdf-signature', image).catch(() =>
        s.report('Could not remember this signature.'),
      );
    s.add('image', page, { image, height: 0.09 });
  }
  function point(e: PointerEvent<HTMLCanvasElement>, start: boolean) {
    const node = e.currentTarget;
    if (start) node.setPointerCapture(e.pointerId);
    if (!node.hasPointerCapture(e.pointerId)) return;
    const ctx = node.getContext('2d');
    if (!ctx) return;
    const rect = node.getBoundingClientRect(),
      x = ((e.clientX - rect.left) * node.width) / rect.width,
      y = ((e.clientY - rect.top) * node.height) / rect.height;
    if (start) {
      ctx.beginPath();
      ctx.moveTo(x, y);
    } else {
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.lineTo(x, y);
      ctx.stroke();
      draw(true);
    }
  }
  function sign() {
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 180;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.font = 'italic 100px cursive';
    ctx.fillText(typed.trim(), 12, 125, 695);
    place(canvas.toDataURL());
  }
  return (
    <>
      <p>
        Visual signatures only. No certificate or identity verification. Use Save copy to keep the
        original.
      </p>
      <label>
        <input type="checkbox" checked={remember} onChange={(e) => save(e.target.checked)} />{' '}
        Remember signature on this device
      </label>
      <canvas
        className="signature-pad"
        ref={pad}
        aria-label="Draw signature"
        width={720}
        height={180}
        onPointerDown={(e) => point(e, true)}
        onPointerMove={(e) => point(e, false)}
      />
      <button
        onClick={() => {
          pad.current?.getContext('2d')?.clearRect(0, 0, 720, 180);
          draw(false);
        }}
      >
        Clear pad
      </button>
      <button
        disabled={!drawn}
        onClick={() => {
          if (pad.current) place(pad.current.toDataURL());
        }}
      >
        Place drawing
      </button>
      <label>
        Signature or initials
        <input value={typed} onChange={(e) => type(e.target.value)} />
      </label>
      <button disabled={!typed.trim()} onClick={sign}>
        Place typed signature
      </button>
      <ImageInput label="Import signature" onImage={place} report={s.report} />
      <button
        onClick={() =>
          void getSetting('pdf-signature')
            .then((url) => (url ? place(url) : s.report('No saved signature on this device.')))
            .catch(() => s.report('Could not open the saved signature.'))
        }
      >
        Use saved signature
      </button>
      <button
        onClick={() =>
          void putSetting('pdf-signature', '')
            .then(() => s.report('Saved signature cleared.'))
            .catch(() => s.report('Could not clear the saved signature.'))
        }
      >
        Forget signature
      </button>
      <button onClick={() => s.add('text', page, { text: new Date().toISOString().slice(0, 10) })}>
        Add date
      </button>
    </>
  );
}
