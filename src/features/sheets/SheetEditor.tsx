import Conflict from '../projects/Conflict';
import { useToolCache } from '../../app/useToolCache';
import { useState } from 'react';
import CellChoices from './CellChoices';
import { runPivot } from './runPivot';
import PivotSummary from './PivotSummary';
import { useSheetShortcuts } from './useSheetShortcuts';
import { Link } from 'react-router-dom';
import { useSheetEditor } from './useSheetEditor';
import SheetHeader from './SheetHeader';
import { Check } from 'lucide-react';
import StructureTools from './StructureTools';
import Grid from './Grid';
import { useStudioState, Context } from './desk/studio';
import Ribbon from './desk/Ribbon';
import Panel from './desk/Panel';
import { Mirror, Zoom } from './desk/View';
import { editable } from './desk/properties';
import './desk/desk.css';
import DataPanel from './DataPanel';
import { lazy, Suspense } from 'react';
const Charts = lazy(() => import('./Charts'));
import FilePanel from './FilePanel';

import SheetViewControls from './SheetViewControls';
import SheetTabs from './SheetTabs';
import WriterGuard from '../writer/WriterGuard';
export default function SheetEditor({ id }: { id: string }) {
  useToolCache('sheets');
  const e = useSheetEditor(id);
  const [collapsed, setCollapsed] = useState(false);
  useSheetShortcuts(e);
  const studio = useStudioState(e);
  const { view, patch, stats, statsValue, open } = studio;
  if (!e.book || !e.sheet)
    return (
      <section className="content">
        <h1>Sheets</h1>
        <p role={e.state.error ? 'alert' : 'status'}>{e.state.error || 'Opening workbook…'}</p>
        <Link to="/sheets/">Back to Sheets</Link>
      </section>
    );
  const { book, sheet } = e;
  return (
    <Context.Provider value={studio}>
      <section className="sheets-studio" data-pivot={!!sheet.pivot} data-collapsed={collapsed}>
        <Conflict
          fork={e.state.fork}
          ready={e.state.status === 'Saved' && !(e.busy || e.draftDirty)}
        />
        <SheetHeader e={e} collapsed={collapsed} setCollapsed={setCollapsed} />
        {!!book.importWarnings?.length && (
          <details className="sheet-notices">
            <summary>Import limitations</summary>
            {book.importWarnings.map((note, i) => (
              <p key={i}>{note}</p>
            ))}
          </details>
        )}
        {(e.error || e.state.error) && (
          <p role="alert" className="sheets-error">
            {e.error || e.state.error}
          </p>
        )}
        <div hidden={collapsed} id="sheet-ribbon-panel">
          {sheet.pivot && e.tab !== 'File' && <PivotSummary key={sheet.id} editor={e} />}
          {!sheet.pivot && <Ribbon />}
          {!sheet.pivot && ['Data', 'Charts'].includes(e.tab) && (
            <fieldset
              disabled={sheet.protected || e.busy}
              className={'sheets-controls ' + (e.tab === 'Data' ? 'sh-data' : 'sh-charts')}
            >
              {e.tab === 'Data' && (
                <DataPanel
                  createPivot={(spec) => runPivot(e, spec)}
                  sheet={sheet}
                  book={book}
                  selection={e.selection}
                  results={e.values}
                  update={e.update}
                  change={e.change}
                  act={e.act}
                />
              )}
              {e.tab === 'Charts' && (
                <Suspense fallback={<span role="status">Loading charts…</span>}>
                  <Charts
                    sheet={sheet}
                    values={e.values}
                    selection={e.selection}
                    update={e.update}
                    act={e.act}
                  />
                </Suspense>
              )}
            </fieldset>
          )}
          {e.tab === 'File' && (
            <FilePanel
              showPreview={studio.panel === 'Print preview'}
              key={sheet.id}
              book={book}
              sheet={sheet}
              values={e.values}
              busy={e.busy || e.calculating || e.stale}
              run={e.run}
              update={(fn) => e.act(() => e.update(fn))}
            />
          )}
          {e.tab === 'Layout' && !sheet.pivot && (
            <div className="sheet-layout">
              <StructureTools
                book={book}
                sheetId={sheet.id}
                selection={e.selection}
                change={e.change}
                run={e.run}
              />
              <SheetViewControls e={e} />
            </div>
          )}
        </div>{' '}
        {view.formula && (
          <div className="sheet-formula">
            <label>
              <span className="sr-only">Range</span>
              <input
                aria-label="Selected range"
                key={e.selection}
                defaultValue={e.selection}
                onBlur={(event) => e.select(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') e.select(event.currentTarget.value);
                }}
              />
            </label>
            <label className="sheet-input">
              fx
              <input
                id="sheet-cell-input"
                aria-label="Cell value or formula"
                value={e.input}
                disabled={!editable(sheet, studio.k) || e.busy}
                onChange={(event) => e.setInput(event.target.value)}
                onBlur={() => {
                  if (e.input !== (sheet.cells[e.selection.split(':')[0]]?.input ?? '')) e.commit();
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    e.commit();
                    event.currentTarget.blur();
                  }
                }}
              />
            </label>
            <CellChoices editor={e} />
            {!sheet.pivot && (
              <button
                title="Apply cell"
                aria-label="Apply cell"
                disabled={!editable(sheet, studio.k) || e.busy}
                onClick={e.commit}
              >
                <Check size={18} />
              </button>
            )}
            {!sheet.pivot && (
              <button
                className="sh-help"
                aria-label="Formula help"
                onClick={() => open('Formula help')}
              >
                ƒx <span>Formula help</span>
              </button>
            )}
          </div>
        )}
        {studio.paint && (
          <button className="sh-hint" onClick={() => studio.pick(undefined)}>
            Choose a destination cell or click to cancel painting
          </button>
        )}
        <div className="sh-work">
          <Grid
            sheet={sheet}
            values={e.values}
            selection={e.selection}
            select={studio.select}
            edit={(text) => {
              if (!view.formula) {
                patch({ formula: true });
                requestAnimationFrame(() => e.edit(text));
              } else e.edit(text);
            }}
            paste={e.paste}
            clear={e.clear}
            copy={e.copy}
          />
          <Mirror />
          <Panel />
        </div>
        <div className="sheet-foot">
          <span role="status" aria-label="Calculation status">
            {e.calculating ? 'Calculating…' : e.stale ? 'Manual · results pending' : 'Calculated'}
          </span>
          <span>
            {sheet.rows.toLocaleString()} rows × {sheet.cols} columns
          </span>
          {stats && (
            <button className="sh-stats" onClick={() => open('Data analysis')}>
              Average {statsValue(stats.Average)} · Count {stats.Count} · Sum{' '}
              {statsValue(stats.Sum)}
            </button>
          )}
          <Zoom />
          <button onClick={() => e.recalculate()}>Recalculate</button>
          {e.busy && <button onClick={e.cancel}>Cancel processing</button>}
        </div>{' '}
        <SheetTabs
          book={book}
          sheet={sheet}
          select={(id) => {
            open('');
            e.setActive(id);
            e.select('A1');
          }}
          change={e.change}
          act={e.act}
          add={e.addSheet}
        />
        <WriterGuard
          pending={e.state.status !== 'Saved' || e.busy || e.draftDirty}
          flush={() => {
            e.commit();
            return e.state.flush();
          }}
          cancel={e.cancel}
        />
      </section>
    </Context.Provider>
  );
}
