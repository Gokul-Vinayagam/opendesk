import { Suspense, lazy, useState } from 'react';
import { X } from 'lucide-react';
import { useStudio } from './studio';
import { Names, Audit } from './Audit';
import { Library } from './Formulas';
import { Form } from './Transfer';
import { DataTools } from './DataTools';
import Page from './Page';
import { Scenario } from './Scenario';
import Review from './Review';
import { View } from './View';
import ValidationPanel from '../ValidationPanel';
import Charts from '../Charts';
import { address, extent } from '../model';
const Media = lazy(() => import('./Media').then((m) => ({ default: m.Media })));
const Output = lazy(() => import('./Output'));
function Body() {
  const { panel, e, s, b, r, open, tab } = useStudio();
  const [search, set] = useState('');
  const pivots = b.sheets.filter((t) => t.pivot);
  const [id, choose] = useState(pivots[0]?.id);
  if (panel === 'Search') {
    const names = [
      'Home',
      'Data',
      'Insert',
      'Page Layout',
      'Formulas',
      'Review',
      'View',
      'Tools',
      'Premium',
      'Charts',
      'Layout',
      'File',
    ];
    return (
      <>
        <label>
          Search tools
          <input value={search} onChange={(v) => set(v.target.value)} />
        </label>
        {[
          ...names,
          'Insert function',
          'Formula help',
          'Conditional formatting',
          'Invoice maker',
          'Page setup',
          'Export PDF',
          'Compress file',
          'Merge sheets',
          'Split sheets',
          'Form',
          'Find & replace',
          'Read aloud',
          'Pictures',
          'Screen recorder',
          'Spelling',
          'Zoom',
          'Data analysis',
          'Name manager',
          'Protection',
          'What-if analysis',
          'Edit ranges',
          'Comments',
          'Link',
          'Attachments',
          'Text to columns',
          'Duplicates',
          'Share workbook',
          'Export picture',
          'Smart toolbox',
        ]
          .filter((n) => n.toLowerCase().includes(search.toLowerCase()))
          .map((n) => (
            <button key={n} onClick={() => (names.includes(n) ? tab(n) : open(n))}>
              {n}
            </button>
          ))}
      </>
    );
  }
  if (panel === 'Pivot chart') {
    const t = pivots.find((t) => t.id === id);
    if (!t)
      return (
        <>
          <p>Create a pivot in Data first, then choose a chart for its summary.</p>
          <button onClick={() => tab('Data')}>Open Data</button>
        </>
      );
    const end = extent(t);
    return (
      <>
        <select aria-label="Pivot source" value={id} onChange={(v) => choose(v.target.value)}>
          {pivots.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <Charts
          key={t.id}
          sheet={t}
          values={e.values}
          selection={'A1:' + address(end.r, end.c)}
          update={(fn) =>
            e.act(() =>
              e.change((b) => ({ ...b, sheets: b.sheets.map((a) => (a.id === id ? fn(a) : a)) })),
            )
          }
          act={e.act}
        />
      </>
    );
  }
  if (panel === 'Conditional formatting')
    return (
      <fieldset disabled={s.protected} className="sh-condition sheets-panel">
        <ValidationPanel sheet={s} selection={r} update={e.update} act={e.act} />
      </fieldset>
    );
  if (
    [
      'Insert function',
      'Financial',
      'Logical',
      'Text',
      'Date & time',
      'Math & trig',
      'Lookup',
      'Quick formula',
      'Recently used',
      'Formula help',
      'Calculation',
      'Error checking',
    ].includes(panel)
  )
    return (
      <>
        {panel === 'Formula help' && ('Writer' in window || 'Rewriter' in window) && (
          <button onClick={() => open('Local assistant')}>
            Open browser AI for a text suggestion
          </button>
        )}
        <Library />
      </>
    );
  if (['Trace precedents', 'Trace dependents', 'Evaluate formula'].includes(panel))
    return <Audit />;
  if (panel === 'Name manager') return <Names />;
  if (panel === 'What-if analysis') return <Scenario />;
  if (panel === 'Form') return <Form />;
  if (
    [
      'Header & footer',
      'Page setup',
      'Print area',
      'Page breaks',
      'Watermark',
      'Background',
    ].includes(panel)
  )
    return <Page />;
  if (['Zoom', 'Task pane', 'Custom views', 'Split window'].includes(panel)) return <View />;
  if (
    [
      'Spelling',
      'Comments',
      'Edit ranges',
      'Protection',
      'Link',
      'Edit links',
      'Developer',
      'Find & replace',
      'Symbol',
      'Shapes',
      'Text box',
    ].includes(panel)
  )
    return <Review key={panel === 'Spelling' || panel.includes('ink') ? r : panel} />;
  if (
    [
      'Pictures',
      'Display text',
      'Draw',
      'Camera',
      'Equation',
      'Icons',
      'Diagram',
      'Read aloud',
      'Screenshot',
      'Local assistant',
    ].includes(panel)
  )
    return <Media />;
  if (
    [
      'Share workbook',
      'Export PDF',
      'Compress file',
      'Output conversion',
      'Attachments',
      'Export picture',
      'Screen recorder',
      'Screen grab & OCR',
      'Image to text',
    ].includes(panel)
  )
    return <Output />;
  return <DataTools />;
}
export default function Panel() {
  const { e, panel, r, s, open } = useStudio();
  if (!panel || s.pivot) return null;
  return (
    <aside
      aria-label={panel + ' pane'}
      className="sh-pane"
      onKeyDown={(ev) => {
        if (ev.key === 'Escape') open('');
      }}
    >
      <header>
        <strong>{panel}</strong>
        <small>{r}</small>
        <button aria-label="Close pane" onClick={() => open('')}>
          <X size={16} />
        </button>
      </header>
      <fieldset key={panel + s.id} disabled={e.busy}>
        <Suspense fallback={<p>Opening…</p>}>
          <Body />
        </Suspense>
      </fieldset>
    </aside>
  );
}
