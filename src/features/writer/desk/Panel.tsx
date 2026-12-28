import Protected from './Protected';
import { NotesPanel } from './Notes';
import { Reading, Translate } from './Reading';
import { Drawing } from './Drawing';
import { lazy, Suspense } from 'react';
import { useTools } from './context';
import WriterDialog from '../WriterDialog';
import { commands } from './commands';
import { Finder, Commands } from './Controls';
import { History, Versions } from './History';
import { Annotations, Directory } from './References';
import { Layout, Sections } from './Layout';
import { Formatting, Analysis, Recipes } from './Text';
import { Structure, Parts, Document } from './Insert';
import { Synonyms, Inspect, LocalWriting } from './Assist';
import { Artwork } from './Graphics';
import { Output, Attachments } from './Output';
import Mail from './Mail';
const Equation = lazy(() => import('./Equation'));
const Recorder = lazy(() =>
  import('../../pdf/desk/Utilities').then((m) => ({ default: m.Recorder })),
);
function Body() {
  const { panel: p } = useTools();
  if (p === 'Find a tool') return <Finder />;
  if (p === 'Formatting') return <Commands tab="Home" />;
  if (p === 'Track changes' || p === 'Compare' || p === 'Review changes') return <History />;
  if (p === 'Version history') return <Versions />;
  if (p === 'Footnote' || p === 'Endnote') return <NotesPanel />;
  if (
    [
      'Table of contents',
      'Update tables',
      'Table of figures',
      'Insert index',
      'Bibliography',
    ].includes(p)
  )
    return <Directory />;
  if (
    [
      'New comment',
      'Comments',
      'Bookmark',
      'Caption',
      'Cross-reference',
      'Mark entry',
      'Citations',
      'Source library',
    ].includes(p)
  )
    return <Annotations />;
  if (p === 'Section pane') return <Sections />;
  if (['Cover page', 'Create outline', 'Envelopes'].includes(p)) return <Structure />;
  if (p in commands.Layout || p === 'Page number' || p === 'Note separator') return <Layout />;
  if (p === 'Quick parts') return <Parts />;
  if (p === 'Insert document') return <Document />;
  if (p === 'Attachments') return <Attachments />;
  if (p === 'Restrict editing') return <Protected />;
  if (p === 'Equation') return <Equation />;
  if (p === 'Draw' || p === 'Sign') return <Drawing />;
  if (p === 'Screen recorder') return <Recorder />;
  if (['Icons', 'Display text', 'Chart', 'Diagram'].includes(p)) return <Artwork />;
  if (['Paragraph design', 'Select text', 'Drop cap'].includes(p)) return <Formatting />;
  if (p === 'Read aloud') return <Reading />;
  if (p === 'Parallel translation') return <Translate />;
  if (p === 'Local writing') return <LocalWriting />;
  if (p === 'Thesaurus') return <Synonyms />;
  if (p === 'Developer tools') return <Inspect />;
  if (p === 'Mail merge') return <Mail />;
  if (p === 'Auto format')
    return (
      <p>
        Start a regular paragraph with one to six # characters and a space. Run Auto format again to
        turn these paragraphs into matching heading levels.
      </p>
    );
  if (['Proofread', 'Word count', 'Academic checklist', 'Agreement checklist'].includes(p))
    return <Analysis />;
  if (
    ['Case and sort', 'Automation', 'Polish', 'Expand contractions', 'Shorten phrases'].includes(p)
  )
    return <Recipes />;
  return <Output />;
}
export default function Panel() {
  const { panel, close, busy, error, message } = useTools();
  return (
    <WriterDialog title={panel} close={close}>
      <div className="wd-panel">
        <Suspense fallback={<p role="status">Opening tool…</p>}>
          <Body />
        </Suspense>
        {busy && <progress aria-label="Working" />}
        {error && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
      </div>
    </WriterDialog>
  );
}
