import LiveTabs from '../projects/LiveTabs';
import { useStudio } from './desk/studio';
import {
  Search,
  Share2,
  Printer,
  ArrowLeft,
  Copy,
  ChevronDown,
  ChevronUp,
  Save,
  Undo2,
  Redo2,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { StudioMark } from '../../components/Suite';
import AppearanceButton from '../../components/AppearanceButton';
import type { useSheetEditor } from './useSheetEditor';
import { saveBook } from './model';
export default function SheetHeader({
  e,
  collapsed,
  setCollapsed,
}: {
  e: ReturnType<typeof useSheetEditor>;
  collapsed: boolean;
  setCollapsed: (value: boolean) => void;
}) {
  const { tab: go, open } = useStudio();
  const navigate = useNavigate(),
    book = e.book!,
    sheet = e.sheet!;
  return (
    <>
      <header className="sheets-heading">
        <Link to="/" title="All files" aria-label="All files">
          <ArrowLeft size={19} />
        </Link>
        <StudioMark app="sheets" />
        <label className="sheet-title">
          <span className="sr-only">Workbook name</span>
          <input
            aria-label="Workbook name"
            value={book.name}
            onChange={(event) => e.act(() => e.change((b) => ({ ...b, name: event.target.value })))}
          />
        </label>
        <span role="status" aria-label="Workbook save status">
          {e.draftDirty ? 'Editing cell…' : e.state.status}
        </span>
        <div className="sheet-quick">
          {!e.state.fork && (
            <LiveTabs live={e.state.live} busy={e.hasDraft || e.busy} replace={e.resetHistory} />
          )}
          <label
            className="sh-auto"
            title="Pause background saves. Recovery and save on exit stay enabled."
          >
            <input
              type="checkbox"
              role="switch"
              checked={e.state.automatic}
              onChange={e.state.toggle}
            />
            AutoSave
          </label>
          <button aria-label="Undo" title="Undo" disabled={!e.undo} onClick={() => e.history(true)}>
            <Undo2 size={18} />
          </button>
          <button
            aria-label="Redo"
            title="Redo"
            disabled={!e.redo}
            onClick={() => e.history(false)}
          >
            <Redo2 size={18} />
          </button>
          <button aria-label="Save" title="Save" onClick={() => void e.state.flush()}>
            <Save size={18} />
          </button>
          <button
            aria-label="Save copy"
            title="Save copy"
            disabled={e.busy}
            onClick={() =>
              e.run(async () => {
                const copy = { ...book, id: crypto.randomUUID(), name: book.name + ' copy' };
                await saveBook(copy);
                navigate('/sheets/?id=' + copy.id);
              })
            }
          >
            <Copy size={18} />
          </button>
          <button
            aria-controls="sheet-ribbon-panel"
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Show ribbon' : 'Collapse ribbon'}
            title={collapsed ? 'Show ribbon' : 'Collapse ribbon'}
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
          </button>
          <AppearanceButton />
          {!sheet.pivot && (
            <>
              <button aria-label="Search tools" title="Search tools" onClick={() => open('Search')}>
                <Search size={17} />
              </button>
              <button
                className="sh-print"
                title="Print settings"
                aria-label="Print settings"
                onClick={() => {
                  setCollapsed(false);
                  go('File');
                }}
              >
                <Printer size={17} />
              </button>
              <button
                aria-label="Share"
                className="sh-share"
                onClick={() => open('Share workbook')}
              >
                <Share2 size={16} />
                <span>Share</span>
              </button>
            </>
          )}
        </div>
      </header>
      <div
        className="sheets-ribbon"
        role="tablist"
        aria-label="Spreadsheet tools"
        onKeyDown={(event) => {
          const tabs = Array.from(
            event.currentTarget.querySelectorAll<HTMLButtonElement>('button'),
          );
          const index = tabs.findIndex((button) => button === event.target);
          const next = (
            {
              ArrowLeft: (index + tabs.length - 1) % tabs.length,
              ArrowRight: (index + 1) % tabs.length,
              Home: 0,
              End: tabs.length - 1,
            } as Record<string, number>
          )[event.key];
          if (typeof next === 'number') {
            event.preventDefault();
            tabs[next].focus();
            tabs[next].click();
          }
        }}
      >
        {(sheet.pivot
          ? ['Summary', 'File']
          : [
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
            ]
        ).map((tab) => (
          <button
            role="tab"
            tabIndex={(tab === 'Summary' ? e.tab !== 'File' : e.tab === tab) ? 0 : -1}
            aria-selected={tab === 'Summary' ? e.tab !== 'File' : e.tab === tab}
            key={tab}
            onClick={() => {
              setCollapsed(false);
              go(tab === 'Summary' ? 'Home' : tab);
            }}
          >
            {tab}
          </button>
        ))}
      </div>
    </>
  );
}
