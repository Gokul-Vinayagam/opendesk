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
import FormatBar from './FormatBar';
import DataPanel from './DataPanel';
import Charts from './Charts';
import FilePanel from './FilePanel';
import ReviewPanel from './ReviewPanel';
import SheetViewControls from './SheetViewControls';
import SheetTabs from './SheetTabs';
import WriterGuard from '../writer/WriterGuard';
export default function SheetEditor({ id }: { id: string }) {
  const e = useSheetEditor(id);
  const [collapsed, setCollapsed] = useState(false);
  useSheetShortcuts(e);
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
    <section className="sheets-studio" data-pivot={!!sheet.pivot} data-collapsed={collapsed}>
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
        <fieldset
          hidden={!!sheet.pivot || ['File', 'Layout'].includes(e.tab)}
          disabled={sheet.protected || e.busy}
          className="sheets-controls"
        >
          {e.tab === 'Home' && (
            <FormatBar
              style={sheet.cells[e.selection.split(':')[0]]?.style ?? {}}
              apply={e.style}
              fill={e.fill}
              merge={e.merge}
              unmerge={e.unmerge}
            />
          )}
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
            <Charts
              sheet={sheet}
              values={e.values}
              selection={e.selection}
              update={e.update}
              act={e.act}
            />
          )}
          {e.tab === 'Review' && (
            <ReviewPanel
              sheet={sheet}
              functions={e.functions}
              selection={e.selection}
              select={e.select}
              update={e.update}
              act={e.act}
            />
          )}
        </fieldset>
        {e.tab === 'File' && (
          <FilePanel
            key={sheet.id}
            book={book}
            sheet={sheet}
            values={e.values}
            busy={e.busy || e.calculating}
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
            disabled={sheet.protected || e.busy}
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
            disabled={sheet.protected || e.busy}
            onClick={e.commit}
          >
            <Check size={18} />
          </button>
        )}
      </div>
      <Grid
        sheet={sheet}
        values={e.values}
        selection={e.selection}
        select={e.select}
        edit={e.edit}
        paste={e.paste}
        clear={e.clear}
        copy={e.copy}
      />
      <div className="sheet-foot">
        <span role="status" aria-label="Calculation status">
          {e.calculating ? 'Calculating…' : 'Calculated'}
        </span>
        <span>
          {sheet.rows.toLocaleString()} rows × {sheet.cols} columns
        </span>
        <button onClick={e.recalculate}>Recalculate</button>
        {e.busy && <button onClick={e.cancel}>Cancel processing</button>}
      </div>{' '}
      <SheetTabs
        book={book}
        sheet={sheet}
        select={(id) => {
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
  );
}
