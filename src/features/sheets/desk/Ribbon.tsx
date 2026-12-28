import * as Icon from 'lucide-react';
import { Tool } from './Button';
import { useStudio, initial } from './studio';
import Home from './Home';
import Overflow from '../../writer/desk/Overflow';
import { rangeOf } from '../model';
import { table } from './data';
import SheetViewControls from '../SheetViewControls';
export default function Ribbon() {
  const { e, r, view, patch, tab, open, change, panel, quick } = useStudio();
  const go = (name: string) => () => tab(name);
  const jump = (i: number) => () => {
    tab('Data');
    requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(
        '.sh-data .sheets-panel>section:nth-child(' + i + ')',
      );
      target?.scrollIntoView({ block: 'nearest', inline: 'start' });
      target
        ?.querySelector<HTMLInputElement>('input,select,textarea')
        ?.focus({ preventScroll: true });
    });
  };
  const enhance = () => change((t) => table(t, r));
  const freeze = () =>
    change((t) => ({
      ...t,
      freeze: Math.min(10, rangeOf(r).s.r),
      freezeCols: Math.min(3, rangeOf(r).s.c),
    }));
  const full = () =>
    e.run(async () => {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.querySelector('.sheets-studio')!.requestFullscreen();
    });
  const tools: Record<string, [string, typeof Icon.Table2, (() => void)?][]> = {
    Insert: [
      ['PivotTable', Icon.TableProperties, jump(5)],
      ['Pivot chart', Icon.ChartPie],
      ['Table', Icon.Table2, enhance],
      ['Pictures', Icon.Image],
      ['Attachments', Icon.Paperclip],
      ['Watermark', Icon.Stamp],
      ['Screenshot', Icon.ScanLine],
      ['Shapes', Icon.Shapes],
      ['Icons', Icon.Smile],
      ['Display text', Icon.Type],
      ['Text box', Icon.TextCursor],
      ['Chart', Icon.ChartColumn, go('Charts')],
      ['Sparklines', Icon.ChartSpline, jump(6)],
      ['Link', Icon.Link],
      ['Equation', Icon.Pi],
      ['Symbol', Icon.Omega],
      ['Form', Icon.ClipboardList],
      ['Camera', Icon.Camera],
      ['Draw', Icon.PenTool],
      ['Diagram', Icon.Layers],
    ],
    Data: [
      ['PivotTable', Icon.TableProperties, jump(5)],
      ['Sort & filter', Icon.ArrowDownAZ, jump(1)],
      ['Show all', Icon.Filter, () => change((t) => ({ ...t, filters: {} }))],
      ['Duplicates', Icon.Copy],
      ['Text to columns', Icon.Columns3],
      ['Validation', Icon.ListChecks, jump(2)],
      ['Fill', Icon.ArrowDownToLine],
      ['Consolidate', Icon.TableCellsMerge],
      ['Drop-down list', Icon.Rows3, jump(2)],
      ['Subtotal', Icon.Sigma],
      ['Group rows', Icon.Group],
      ['Get data', Icon.FilePlus2],
      ['Edit links', Icon.Link],
      ['Refresh all', Icon.RefreshCw],
      ['What-if analysis', Icon.FlaskConical],
      ['Goal seek', Icon.Target],
      ['Data analysis', Icon.ChartNoAxesCombined],
    ],
    'Page Layout': [
      [
        'Print preview',
        Icon.Printer,
        () => {
          tab('File');
          open('Print preview');
        },
      ],
      ['Page setup', Icon.FileText],
      ['Print area', Icon.Square],
      ['Header & footer', Icon.PanelTop],
      ['Page breaks', Icon.Rows3],
      ['Page break preview', Icon.ScanEye, () => patch({ breaks: !view.breaks })],
      ['Themes', Icon.Palette],
      ['Background', Icon.Image],
      ['Watermark', Icon.Stamp],
      ['Enhance table', Icon.TableProperties, enhance],
      ['Rows & columns', Icon.Columns3, go('Layout')],
    ],
    Formulas: [
      ['Insert function', Icon.FunctionSquare],
      ['AutoSum', Icon.Sigma, () => quick('SUM')],
      ['Recently used', Icon.BookOpen],
      ['Financial', Icon.Receipt],
      ['Logical', Icon.ListChecks],
      ['Text', Icon.Type],
      ['Date & time', Icon.NotebookText],
      ['Lookup', Icon.Search],
      ['Math & trig', Icon.Calculator],
      ['Quick formula', Icon.Sigma],
      ['Formula help', Icon.FileSearch],
      ['Name manager', Icon.BookOpen],
      ['Trace precedents', Icon.ArrowUpFromLine],
      ['Trace dependents', Icon.ArrowDownToLine],
      ['Clear trace', Icon.Replace, () => open('')],
      ['Show formulas', Icon.Eye, () => patch({ expressions: !view.expressions })],
      ['Evaluate formula', Icon.Calculator],
      ['Error checking', Icon.TriangleAlert],
      ['Calculation', Icon.RefreshCw],
    ],
    Review: [
      ['Spelling', Icon.SpellCheck],
      ['Read aloud', Icon.Volume2],
      ['Comments', Icon.MessageSquareText],
      ['Show notes', Icon.Eye, () => patch({ comments: !view.comments })],
      ['Edit ranges', Icon.LockKeyhole],
      ['Protection', Icon.Shield],
      ['Share workbook', Icon.Share2],
      ['Find & replace', Icon.Replace],
    ],
    View: [
      ['Normal', Icon.Grid2x2, () => patch(initial)],
      ['Page break preview', Icon.FileSpreadsheet, () => patch({ breaks: !view.breaks })],
      ['Page layout', Icon.FileText, go('Page Layout')],
      ['Eye comfort', Icon.Eye, () => patch({ eye: !view.eye })],
      ['Highlight axes', Icon.ScanEye, () => patch({ highlight: !view.highlight })],
      ['Custom views', Icon.Monitor],
      ...(document.fullscreenEnabled
        ? [['Full screen', Icon.Fullscreen, full] as [string, typeof Icon.Table2, () => void]]
        : []),
      ['Task pane', Icon.PanelRight],
      ['Zoom', Icon.ZoomIn],
      ['100%', Icon.Maximize, () => patch({ zoom: 100 })],
      ['Freeze panes', Icon.PanelLeft, freeze],
      ['Split window', Icon.Columns2],
      ['New window', Icon.AppWindow, () => window.open(location.href, '_blank', 'noopener')],
    ],
    Tools: [
      ['Form', Icon.ClipboardList],
      ['Invoice maker', Icon.Receipt],
      ['Split sheets', Icon.Split],
      ['Merge sheets', Icon.Merge],
      ['Enhance table', Icon.TableProperties, enhance],
      ['Quick formula', Icon.Sigma],
      ['Smart toolbox', Icon.Replace],
      ['Macros', Icon.Workflow],
      ['Python editor', Icon.Code],
      ['VB editor', Icon.FileCode],
      ['Developer', Icon.Code2],
      ['Protection', Icon.Shield],
      ['Attachments', Icon.Paperclip],
    ],
    Premium: [
      ['Export picture', Icon.Image],
      ['Image to text', Icon.FileSearch],
      ['Export PDF', Icon.FileDown],
      ['Screen grab & OCR', Icon.ScanLine],
      ['Output conversion', Icon.FileOutput],
      ['Screen recorder', Icon.Video],
      ['Smart toolbox', Icon.Replace],
      ['Enhance table', Icon.TableProperties, enhance],
      ['Compress file', Icon.FileArchive],
      ['Data analysis', Icon.ChartNoAxesCombined],
      ['Formula help', Icon.Sigma],
    ],
  };
  const pressed: Record<string, boolean> = {
    'Page break preview': view.breaks,
    'Eye comfort': view.eye,
    'Highlight axes': view.highlight,
    'Show notes': view.comments,
    'Show formulas': view.expressions,
  };
  if (!tools[e.tab] && e.tab !== 'Home') return null;
  return (
    <Overflow selector=".sh-ribbon" tab={e.tab}>
      <fieldset className="sh-ribbon" disabled={e.busy} key={e.tab} aria-label={e.tab + ' tools'}>
        {e.tab === 'Home' ? (
          <Home />
        ) : (
          <>
            {e.tab === 'Premium' && <strong>All tools free</strong>}
            {tools[e.tab].map(([name, icon, action]) => (
              <Tool
                key={name}
                name={name}
                icon={icon}
                action={action}
                pressed={pressed[name] ?? panel === name}
              />
            ))}
            {e.tab === 'View' && (
              <>
                <div className="sh-stack">
                  {(['formula', 'headings', 'grid'] as const).map((k, i) => (
                    <label key={k}>
                      <input
                        type="checkbox"
                        checked={view[k]}
                        onChange={() => patch({ [k]: !view[k] })}
                      />
                      {['Formula bar', 'Headings', 'Gridlines'][i]}
                    </label>
                  ))}
                </div>
                <SheetViewControls e={e} />
              </>
            )}
          </>
        )}
      </fieldset>
    </Overflow>
  );
}
