import { useState, useRef, type PointerEvent } from 'react';
import { usePicture } from './picture';
import { ImageInput } from '../../pdf/Signature';
import { useTools } from './context';
export function Drawing() {
  const { panel, work, report } = useTools();
  const insert = usePicture();
  return <DrawPad panel={panel} work={work} report={report} insert={insert} />;
}
export function DrawPad({
  panel,
  insert,
  work,
  report,
}: {
  panel: string;
  insert: (src: string) => void;
  report: (msg: string) => void;
  work: (fn: () => Promise<void>) => Promise<void>;
}) {
  const pad = useRef<HTMLCanvasElement>(null);
  const [color, change] = useState('#143872');
  const [width, size] = useState(4);
  const [typed, set] = useState('');
  const [drawn, draw] = useState(false);

  function ink(v: PointerEvent<HTMLCanvasElement>) {
    const c = v.currentTarget;
    const start = v.type === 'pointerdown';
    if (start) c.setPointerCapture(v.pointerId);
    if (!c.hasPointerCapture(v.pointerId)) return;
    const box = c.getBoundingClientRect();
    const x = ((v.clientX - box.left) * c.width) / box.width,
      y = ((v.clientY - box.top) * c.height) / box.height;
    const ctx = c.getContext('2d')!;
    if (start) {
      ctx.beginPath();
      ctx.moveTo(x, y);
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineTo(x, y);
      ctx.stroke();
      draw(true);
    }
  }
  return (
    <>
      <canvas
        ref={pad}
        aria-label="Draw with your finger or mouse"
        width={840}
        height={350}
        onPointerDown={ink}
        onPointerMove={ink}
        onPointerUp={(v) => v.currentTarget.releasePointerCapture(v.pointerId)}
      />
      <div className="wd-row">
        <label>
          Ink color
          <input type="color" value={color} onChange={(v) => change(v.target.value)} />
        </label>
        <label>
          Pen width
          <input
            type="range"
            min={1}
            max={22}
            value={width}
            onChange={(v) => size(+v.target.value)}
          />
        </label>
        <button
          onClick={() => {
            pad.current!.getContext('2d')!.clearRect(0, 0, 840, 350);
            draw(false);
          }}
        >
          Clear ink
        </button>
        <button disabled={!drawn} onClick={() => insert(pad.current!.toDataURL())}>
          Insert ink
        </button>
      </div>
      {panel === 'Sign' && (
        <>
          <small>
            Places a signature image. For certificate signing, export to PDF and use PDF Studio.
          </small>
          <label>
            Type name
            <input value={typed} onChange={(v) => set(v.target.value)} />
          </label>
          <button
            disabled={!typed.trim()}
            onClick={() =>
              void work(async () => {
                const c = document.createElement('canvas');
                c.width = 840;
                c.height = 180;
                const ctx = c.getContext('2d')!;
                ctx.font = 'italic 100px cursive';
                ctx.fillStyle = color;
                ctx.fillText(typed, 16, 118, 808);
                insert(c.toDataURL());
              })
            }
          >
            Insert typed signature
          </button>
        </>
      )}
      <ImageInput
        label="Upload drawing or signature"
        onImage={(src) => insert(src)}
        report={report}
      />
    </>
  );
}
