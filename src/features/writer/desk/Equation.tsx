import { useRef, useState, useMemo } from 'react';
import { usePicture } from './picture';
import { useTools } from './context';
import katex from 'katex';
import 'katex/dist/katex.min.css';
export default function Equation() {
  const insert = usePicture();
  const { work } = useTools();
  return <MathImage insert={insert} work={work} />;
}
export function MathImage({
  insert,
  work,
}: {
  insert: (src: string, alt: string) => void;
  work: (fn: () => Promise<void>) => Promise<void>;
}) {
  const [tex, set] = useState('x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}');

  const target = useRef<HTMLDivElement>(null);
  const html = useMemo(() => {
    try {
      return katex.renderToString(tex, {
        trust: false,
        strict: 'error',
        maxExpand: 500,
        maxSize: 15,
        displayMode: true,
        output: 'html',
      });
    } catch {
      return null;
    }
  }, [tex]);
  return (
    <>
      <label>
        LaTeX equation
        <textarea value={tex} maxLength={600} onChange={(v) => set(v.target.value)} />
      </label>
      <div className="wd-equation" ref={target} dangerouslySetInnerHTML={{ __html: html ?? '' }} />
      {!html && <p>Check the equation syntax. Only supported mathematical commands are allowed.</p>}
      <button
        disabled={!html || !tex.trim()}
        onClick={() =>
          void work(async () => {
            const { default: render } = await import('html2canvas');
            await document.fonts.ready;
            const el = target.current!;
            if (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > 600)
              throw Error('This equation is too large. Split it into shorter equations.');
            const img = await render(el, { logging: false, scale: 2, backgroundColor: null });
            insert(img.toDataURL(), tex);
          })
        }
      >
        Insert equation image
      </button>
    </>
  );
}
