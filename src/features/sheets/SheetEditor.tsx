import CellChoices from './CellChoices';
import { runPivot } from './runPivot';
import PivotSummary from './PivotSummary';
import { useSheetShortcuts } from './useSheetShortcuts';
import { Link, useNavigate } from 'react-router-dom';
import { useSheetEditor } from './useSheetEditor';
import { saveBook } from './model';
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
  const e = useSheetEditor(id),
    navigate = useNavigate();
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
    <section className="sheets-studio" data-pivot={!!sheet.pivot}>
      <header className="sheets-heading">
        <div>
          <span className="eyebrow">LOCAL · PRIVATE · CONNECTED IDEAS</span>
          <label className="sheet-title">
            <span className="sr-only">Workbook name</span>
            <input
              aria-label="Workbook name"
              value={book.name}
              onChange={(event) =>
                e.act(() => e.change((b) => ({ ...b, name: event.target.value })))
              }
            />
          </label>
        </div>
        <div>
          <span role="status" aria-label="Workbook save status">
            {e.draftDirty ? 'Editing cell…' : e.state.status}
          </span>
          <Link to="/">All files</Link>
        </div>
      </header>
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
      <div className="sheets-ribbon" role="tablist" aria-label="Spreadsheet tools">
        {(sheet.pivot ? ['Summary', 'File'] : ['Home', 'Data', 'Charts', 'Review', 'File']).map(
          (tab) => (
            <button
              role="tab"
              aria-selected={tab === 'Summary' ? e.tab !== 'File' : e.tab === tab}
              key={tab}
              onClick={() => e.setTab(tab === 'Summary' ? 'Home' : tab)}
            >
              {tab}
            </button>
          ),
        )}
        <button disabled={!e.undo} onClick={() => e.history(true)}>
          Undo
        </button>
        <button disabled={!e.redo} onClick={() => e.history(false)}>
          Redo
        </button>
        <button onClick={() => void e.state.flush()}>Save</button>
        <button
          disabled={e.busy}
          onClick={() =>
            e.run(async () => {
              const copy = { ...book, id: crypto.randomUUID(), name: book.name + ' copy' };
              await saveBook(copy);
              navigate('/sheets/?id=' + copy.id);
            })
          }
        >
          Save copy
        </button>
      </div>
      {sheet.pivot && e.tab !== 'File' && <PivotSummary key={sheet.id} editor={e} />}
      <fieldset
        hidden={!!sheet.pivot}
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
      <div className="sheet-formula">
        <label>
          Range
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
          <button disabled={sheet.protected || e.busy} onClick={e.commit}>
            Apply cell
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
      {!sheet.pivot && (
        <StructureTools
          book={book}
          sheetId={sheet.id}
          selection={e.selection}
          change={e.change}
          run={e.run}
        />
      )}
      <SheetViewControls e={e} />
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
