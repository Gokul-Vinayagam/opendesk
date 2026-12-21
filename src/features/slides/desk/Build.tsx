import { useState } from 'react';
import { item } from '../model';
import { templates, fromTemplate } from '../templates';
import { useDesk } from './context';
import { arrange, layouts } from './layout';
import { paths, shapeName, isGeometry } from './shapes';
import { Generate } from './Generate';
export function Build() {
  const { d, s, panel, add, edit, change, close, insert, go } = useDesk();
  const [title, set] = useState(s.section ?? '');
  const [n, size] = useState(d.widthInches ?? 13.333333);
  if (panel === 'Slide size')
    return (
      <>
        <p>
          Choose the physical size of the exported widescreen PPTX. The canvas keeps the same 16:9
          proportions.
        </p>
        <label>
          Width in inches
          <input
            type="number"
            min="4"
            max="40"
            step=".1"
            value={n}
            onChange={(e) => size(+e.target.value)}
          />
        </label>
        <span>Height {((n * 9) / 16).toFixed(2)} inches</span>
        <button
          disabled={n < 4 || n > 40}
          onClick={() => {
            change((d) => ({ ...d, widthInches: n }));
            close();
          }}
        >
          Apply size
        </button>
      </>
    );
  if (panel === 'Resources')
    return (
      <>
        <p>Insert a complete editable example after this slide.</p>
        {Object.keys(templates).map((k) => (
          <button key={k} onClick={() => add(...fromTemplate(k as keyof typeof templates).slides)}>
            {k}
          </button>
        ))}
      </>
    );
  if (panel === 'Layout')
    return (
      <>
        <p>
          Reflow the text boxes on this slide. Other objects stay in place. Review wrapping after
          changes.
        </p>
        <div className="sd-choices">
          {layouts.map((k) => (
            <button
              key={k}
              onClick={() => {
                if (edit((v) => arrange(v, k))) close();
              }}
            >
              {k}
            </button>
          ))}
        </div>
        <button
          onClick={() => {
            if (edit((v) => arrange(v, 'Title and body'))) close();
          }}
        >
          Reset to title and body
        </button>
      </>
    );
  if (panel === 'Sections')
    return (
      <>
        <label>
          Section starts on this slide
          <input value={title} maxLength={100} onChange={(v) => set(v.target.value)} />
        </label>
        <button
          onClick={() => {
            edit((s) => ({ ...s, section: title.trim() || undefined }));
            close();
          }}
        >
          Set section
        </button>
        {s.section && (
          <button
            onClick={() => {
              edit((s) => ({ ...s, section: undefined }));
              close();
            }}
          >
            Remove section label
          </button>
        )}
        {d.slides.map((v, i) => (
          <button
            key={v.id}
            onClick={() => {
              go(v.id);
              close();
            }}
          >
            {i + 1} · {v.section && v.section + ' / '}
            {v.name}
          </button>
        ))}
      </>
    );
  if (panel === 'Shapes')
    return (
      <div className="sd-choices">
        {Object.keys(paths)
          .filter(isGeometry)
          .map((shape) => (
            <button
              key={shape}
              onClick={() =>
                insert({
                  ...item('rect'),
                  shape,
                  width: 300,
                  height: 220,
                  fill: '#2967a4',
                  color: '#ffffff',
                  align: 'center',
                })
              }
            >
              <svg width="32" height="28" viewBox="0 0 100 100" aria-hidden="true">
                <path d={paths[shape]} fill="currentColor" />
              </svg>
              {shapeName(shape)}
            </button>
          ))}
      </div>
    );
  if (panel === 'Symbols')
    return (
      <>
        <p>Insert an editable symbol or shape.</p>
        <div className="sd-choices">
          {Array.from('©®™€₹£¥±×÷∞∑√πθ≤≥≈≠°µΩαβγδ∆∫→•✓✗').map((v) => (
            <button
              key={v}
              onClick={() =>
                insert({
                  ...item(),
                  transparent: true,
                  text: v,
                  width: 185,
                  height: 186,
                  fontSize: 124,
                  align: 'center',
                  vertical: 'middle',
                })
              }
            >
              {v}
            </button>
          ))}
        </div>
      </>
    );
  return <Generate />;
}
